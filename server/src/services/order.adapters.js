const mongoose = require('mongoose');

const isTempAdapter = true;

const tempProductCatalog = new Map();

function tempSeedProduct(product) {
  const id = String(product._id);
  tempProductCatalog.set(id, {
    _id: id,
    name: product.name,
    skuNormalized: product.skuNormalized,
    price: product.price,
    quantity: product.quantity,
    active: product.active !== false
  });
}

function tempClearProducts() {
  tempProductCatalog.clear();
}

async function tempFetchActiveProducts(productIds) {
  const results = [];
  for (const id of productIds) {
    const product = tempProductCatalog.get(String(id));
    if (product && product.active) {
      results.push({ ...product });
    }
  }
  return results;
}

async function tempDecrementStock({ items, orderId, session, actorId }) {
  if (!Array.isArray(items) || items.length === 0) {
    const error = new Error('Items are required for stock decrement.');
    error.code = 'VALIDATION_ERROR';
    throw error;
  }
  if (!session || typeof session.startTransaction !== 'function') {
    const error = new Error('A valid MongoDB session is required for stock decrement.');
    error.code = 'TRANSACTION_REQUIRED';
    throw error;
  }
  for (const item of items) {
    const product = tempProductCatalog.get(String(item.productId));
    if (!product) {
      const error = new Error('Product not found for stock decrement.');
      error.code = 'PRODUCT_NOT_FOUND';
      throw error;
    }
    if (product.quantity < item.quantity) {
      const error = new Error('Insufficient stock.');
      error.code = 'INSUFFICIENT_STOCK';
      throw error;
    }
    product.quantity -= item.quantity;
  }
  return { orderId: String(orderId), actorId: actorId ? String(actorId) : null };
}

async function tempRestoreStock({ items, orderId, session, actorId }) {
  if (!Array.isArray(items) || items.length === 0) {
    const error = new Error('Items are required for stock restore.');
    error.code = 'VALIDATION_ERROR';
    throw error;
  }
  if (!session || typeof session.startTransaction !== 'function') {
    const error = new Error('A valid MongoDB session is required for stock restore.');
    error.code = 'TRANSACTION_REQUIRED';
    throw error;
  }
  for (const item of items) {
    const product = tempProductCatalog.get(String(item.productId));
    if (!product) {
      const error = new Error('Product not found for stock restore.');
      error.code = 'PRODUCT_NOT_FOUND';
      throw error;
    }
    product.quantity += item.quantity;
  }
  return { orderId: String(orderId), actorId: actorId ? String(actorId) : null };
}

function tempObjectId() {
  return new mongoose.Types.ObjectId();
}

module.exports = {
  isTempAdapter,
  tempSeedProduct,
  tempClearProducts,
  tempFetchActiveProducts,
  tempDecrementStock,
  tempRestoreStock,
  tempObjectId
};