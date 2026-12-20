const mongoose = require('mongoose');
const Product = require('../models/Product');
const StockAdjustment = require('../models/StockAdjustment');
const AppError = require('../utils/AppError');
const { emitToStaff } = require('../socket');

function toStockDTO(product) {
  return {
    productId: product._id,
    name: product.name,
    sku: product.skuNormalized,
    quantity: product.quantity,
    reorderLevel: product.reorderLevel,
    lowStock: product.quantity <= product.reorderLevel,
    active: product.active
  };
}

function toMovementDTO(movement) {
  const product = movement.productId;
  const populated = product && product.name !== undefined;

  return {
    id: movement._id,
    product: populated
      ? { id: product._id, name: product.name, sku: product.skuNormalized }
      : { id: product },
    delta: movement.delta,
    reason: movement.reason,
    sourceType: movement.sourceType,
    sourceId: movement.sourceId || null,
    createdBy: movement.createdBy,
    createdAt: movement.createdAt
  };
}

// Returns the updated product, or null if it doesn't exist or the change would go below zero
function changeQuantity(productId, delta, session) {
  const filter = { _id: productId };
  if (delta < 0) filter.quantity = { $gte: -delta };

  return Product.findOneAndUpdate(filter, { $inc: { quantity: delta } }, { new: true, session });
}

function insufficientStock(productId) {
  return new AppError(409, 'INSUFFICIENT_STOCK', 'Not enough stock for this change', [
    { productId: String(productId) }
  ]);
}

function emitStockChanged(changes) {
  changes.forEach((change) => emitToStaff('stock:changed', change));
}

async function getStockOverview({ page, limit, lowStock }) {
  const filter = {};
  if (lowStock) {
    filter.$expr = { $lte: ['$quantity', '$reorderLevel'] };
  }

  const [products, total] = await Promise.all([
    Product.find(filter)
      .sort({ name: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter)
  ]);

  return { items: products.map(toStockDTO), total };
}

async function listMovements({ productId, sourceType, page, limit }) {
  const filter = {};
  if (productId) filter.productId = productId;
  if (sourceType) filter.sourceType = sourceType;

  const [movements, total] = await Promise.all([
    StockAdjustment.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('productId', 'name skuNormalized')
      .lean(),
    StockAdjustment.countDocuments(filter)
  ]);

  return { items: movements.map(toMovementDTO), total };
}

async function adjustStock({ productId, delta, reason, actorId }) {
  let result;

  await mongoose.connection.transaction(async (session) => {
    const product = await changeQuantity(productId, delta, session);
    if (!product) {
      const exists = await Product.exists({ _id: productId }).session(session);
      if (!exists) throw new AppError(404, 'NOT_FOUND', 'Product not found');
      throw insufficientStock(productId);
    }

    const [movement] = await StockAdjustment.create(
      [{ productId, delta, reason: reason.trim(), createdBy: actorId, sourceType: 'manual' }],
      { session }
    );

    result = { product, movement };
  });

  emitStockChanged([{ productId: result.product._id, quantity: result.product.quantity }]);

  return {
    quantity: result.product.quantity,
    movement: toMovementDTO(result.movement)
  };
}

// Generated rows (order/cancellation) and reversals themselves can't be reversed
async function reverseMovement({ movementId, actorId }) {
  let result;

  await mongoose.connection.transaction(async (session) => {
    const original = await StockAdjustment.findById(movementId).session(session);
    if (!original) throw new AppError(404, 'NOT_FOUND', 'Movement not found');

    if (original.sourceType !== 'manual' || original.sourceId) {
      throw new AppError(409, 'NOT_REVERSIBLE', 'Only manual adjustments can be reversed');
    }

    const alreadyReversed = await StockAdjustment.exists({
      sourceType: 'manual',
      sourceId: original._id
    }).session(session);
    if (alreadyReversed) {
      throw new AppError(409, 'ALREADY_REVERSED', 'This adjustment has already been reversed');
    }

    const product = await changeQuantity(original.productId, -original.delta, session);
    if (!product) throw insufficientStock(original.productId);

    const [movement] = await StockAdjustment.create(
      [
        {
          productId: original.productId,
          delta: -original.delta,
          reason: `Reversal: ${original.reason}`,
          createdBy: actorId,
          sourceType: 'manual',
          sourceId: original._id
        }
      ],
      { session }
    );

    result = { product, movement };
  });

  emitStockChanged([{ productId: result.product._id, quantity: result.product.quantity }]);

  return {
    quantity: result.product.quantity,
    movement: toMovementDTO(result.movement)
  };
}

// Called by the orders module inside its own transaction. Writes run one after
// another on purpose, the same session can't be shared across parallel writes.
async function decrementForOrder({ items, orderId, session, actorId }) {
  const changes = [];

  for (const item of items) {
    const product = await changeQuantity(item.productId, -item.quantity, session);
    if (!product) throw insufficientStock(item.productId);
    changes.push({ productId: product._id, quantity: product.quantity });
  }

  await StockAdjustment.insertMany(
    items.map((item) => ({
      productId: item.productId,
      delta: -item.quantity,
      reason: 'Order placed',
      createdBy: actorId,
      sourceType: 'order',
      sourceId: orderId
    })),
    { session }
  );

  return changes;
}

async function restoreForCancellation({ items, orderId, session, actorId }) {
  const alreadyRestored = await StockAdjustment.exists({
    sourceType: 'cancellation',
    sourceId: orderId
  }).session(session);
  if (alreadyRestored) return [];

  const changes = [];

  for (const item of items) {
    const product = await changeQuantity(item.productId, item.quantity, session);
    if (!product) throw new AppError(404, 'NOT_FOUND', 'Product not found');
    changes.push({ productId: product._id, quantity: product.quantity });
  }

  await StockAdjustment.insertMany(
    items.map((item) => ({
      productId: item.productId,
      delta: item.quantity,
      reason: 'Order cancelled',
      createdBy: actorId,
      sourceType: 'cancellation',
      sourceId: orderId
    })),
    { session }
  );

  return changes;
}

module.exports = {
  getStockOverview,
  listMovements,
  adjustStock,
  reverseMovement,
  decrementForOrder,
  restoreForCancellation,
  emitStockChanged
};
