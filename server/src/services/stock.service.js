const mongoose = require('mongoose');
const Product = require('../models/Product');
const StockAdjustment = require('../models/StockAdjustment');

function stockError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function stockPublic(product) {
  return {
    _id: product._id,
    name: product.name,
    sku: product.skuNormalized,
    quantity: product.quantity,
    reorderLevel: product.reorderLevel,
    lowStock: product.quantity <= product.reorderLevel,
    active: product.active
  };
}

function movementPublic(movement) {
  const { productId: product, createdBy: user } = movement;

  return {
    _id: movement._id,
    product: product && product.name !== undefined
      ? { _id: product._id, name: product.name, sku: product.skuNormalized }
      : { _id: product },
    delta: movement.delta,
    reason: movement.reason,
    sourceType: movement.sourceType,
    sourceId: movement.sourceId || null,
    createdBy: user && user.name !== undefined
      ? { _id: user._id, name: user.name }
      : { _id: user },
    createdAt: movement.createdAt
  };
}

const movementPopulate = [
  { path: 'productId', select: 'name skuNormalized' },
  { path: 'createdBy', select: 'name' }
];

// Returns the updated product, or null if it doesn't exist or would go below zero
function changeQuantity(productId, delta, session) {
  const filter = { _id: productId };
  if (delta < 0) filter.quantity = { $gte: -delta };

  return Product.findOneAndUpdate(
    filter,
    { $inc: { quantity: delta } },
    { returnDocument: 'after', session }
  );
}

async function inTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

async function getStockOverview({ skip, limit, lowStock, active }) {
  const filter = {};
  if (lowStock) {
    filter.$expr = { $lte: ['$quantity', '$reorderLevel'] };
  }
  if (active !== undefined) filter.active = active;

  const [products, total] = await Promise.all([
    Product.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
    Product.countDocuments(filter)
  ]);

  return { items: products.map(stockPublic), total };
}

// Only active products are counted. Low stock means above zero but at or
// below the reorder level, so it doesn't overlap with out of stock.
async function getStockSummary() {
  const [totals] = await Product.aggregate([
    { $match: { active: true } },
    {
      $group: {
        _id: null,
        products: { $sum: 1 },
        outOfStock: { $sum: { $cond: [{ $eq: ['$quantity', 0] }, 1, 0] } },
        lowStock: {
          $sum: {
            $cond: [
              { $and: [{ $gt: ['$quantity', 0] }, { $lte: ['$quantity', '$reorderLevel'] }] },
              1,
              0
            ]
          }
        },
        stockValue: { $sum: { $multiply: ['$price', '$quantity'] } }
      }
    }
  ]);

  if (!totals) {
    return { products: 0, inStock: 0, lowStock: 0, outOfStock: 0, stockValue: 0 };
  }

  return {
    products: totals.products,
    inStock: totals.products - totals.lowStock - totals.outOfStock,
    lowStock: totals.lowStock,
    outOfStock: totals.outOfStock,
    stockValue: totals.stockValue
  };
}

// Units added and removed per day (UTC) for the last `days` days, oldest
// first. Days with no movements are included as zeros.
async function getMovementTrend(days) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));

  const rows = await StockAdjustment.aggregate([
    { $match: { createdAt: { $gte: start } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        stockIn: { $sum: { $cond: [{ $gt: ['$delta', 0] }, '$delta', 0] } },
        stockOut: { $sum: { $cond: [{ $lt: ['$delta', 0] }, { $abs: '$delta' }, 0] } }
      }
    }
  ]);

  const byDate = new Map(rows.map((row) => [row._id, row]));
  const trend = [];

  for (let i = 0; i < days; i += 1) {
    const day = new Date(start);
    day.setUTCDate(start.getUTCDate() + i);
    const date = day.toISOString().slice(0, 10);
    const row = byDate.get(date);

    trend.push({ date, stockIn: row ? row.stockIn : 0, stockOut: row ? row.stockOut : 0 });
  }

  return trend;
}

async function listMovements({ productId, sourceType, skip, limit }) {
  const filter = {};
  if (productId) filter.productId = productId;
  if (sourceType) filter.sourceType = sourceType;

  const [movements, total] = await Promise.all([
    StockAdjustment.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .populate(movementPopulate),
    StockAdjustment.countDocuments(filter)
  ]);

  return { items: movements.map(movementPublic), total };
}

async function adjustStock({ productId, delta, reason, actorId }) {
  const { product, movement } = await inTransaction(async (session) => {
    const product = await changeQuantity(productId, delta, session);
    if (!product) {
      const exists = await Product.exists({ _id: productId }).session(session);
      if (!exists) throw stockError('PRODUCT_NOT_FOUND', 'Product not found.');
      throw stockError('INSUFFICIENT_STOCK', 'This change would make the quantity negative.');
    }

    const [movement] = await StockAdjustment.create(
      [{ productId, delta, reason: reason.trim(), createdBy: actorId, sourceType: 'manual' }],
      { session }
    );

    return { product, movement };
  });

  await movement.populate(movementPopulate);

  return { product: stockPublic(product), movement: movementPublic(movement) };
}

// Only manual adjustments can be undone, and only once. Order and
// cancellation movements are fixed.
async function reverseMovement({ movementId, actorId }) {
  const { product, movement } = await inTransaction(async (session) => {
    const original = await StockAdjustment.findById(movementId).session(session);
    if (!original) throw stockError('NOT_FOUND', 'Movement not found.');

    if (original.sourceType !== 'manual' || original.sourceId) {
      throw stockError('NOT_REVERSIBLE', 'Only manual adjustments can be reversed.');
    }

    const alreadyReversed = await StockAdjustment.exists({
      sourceType: 'manual',
      sourceId: original._id
    }).session(session);
    if (alreadyReversed) {
      throw stockError('ALREADY_REVERSED', 'This adjustment has already been reversed.');
    }

    const product = await changeQuantity(original.productId, -original.delta, session);
    if (!product) {
      throw stockError('INSUFFICIENT_STOCK', 'Reversing this would make the quantity negative.');
    }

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

    return { product, movement };
  });

  await movement.populate(movementPopulate);

  return { product: stockPublic(product), movement: movementPublic(movement) };
}

// Used by the orders module inside its own transaction. Writes run one after
// another since a session can't be shared between parallel operations.
async function decrementForOrder({ items, orderId, session, actorId }) {
  const changes = [];

  for (const item of items) {
    const product = await changeQuantity(item.productId, -item.quantity, session);
    if (!product) throw stockError('INSUFFICIENT_STOCK', 'Requested quantity exceeds available stock.');
    changes.push(stockPublic(product));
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
    if (!product) throw stockError('PRODUCT_NOT_FOUND', 'Product not found.');
    changes.push(stockPublic(product));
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

// Call after the transaction commits
function emitStockChanged(io, changes) {
  if (!io) return;
  for (const change of changes) {
    io.to('role:staff').emit('stock:changed', change);
    io.to('role:admin').emit('stock:changed', change);
  }
}

module.exports = {
  getStockOverview,
  getStockSummary,
  getMovementTrend,
  listMovements,
  adjustStock,
  reverseMovement,
  decrementForOrder,
  restoreForCancellation,
  emitStockChanged
};
