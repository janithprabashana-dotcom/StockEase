const mongoose = require('mongoose');

const ALLOWED_FIELDS = ['name', 'sku', 'categoryId', 'supplierId', 'price', 'reorderLevel', 'active'];

function isValidObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value);
}

function normalizeSku(sku) {
  return String(sku).trim().toUpperCase();
}

function validateProductInput(body, { partial = false } = {}) {
  const errors = [];

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    errors.push('Request body must be an object');
    return { valid: false, errors };
  }

  const unknownFields = Object.keys(body).filter((key) => !ALLOWED_FIELDS.includes(key));
  if (unknownFields.length > 0) {
    errors.push(`These fields cannot be set: ${unknownFields.join(', ')}`);
  }

  const has = (field) => body[field] !== undefined;

  if (!partial || has('name')) {
    if (typeof body.name !== 'string' || body.name.trim() === '') {
      errors.push('name is required');
    }
  }

  if (!partial || has('sku')) {
    if (typeof body.sku !== 'string' || body.sku.trim() === '') {
      errors.push('sku is required');
    }
  }

  if (!partial || has('categoryId')) {
    if (!isValidObjectId(body.categoryId)) {
      errors.push('categoryId must be a valid ObjectId');
    }
  }

  if (has('supplierId') && body.supplierId !== null && !isValidObjectId(body.supplierId)) {
    errors.push('supplierId must be a valid ObjectId');
  }

  if (!partial || has('price')) {
    if (typeof body.price !== 'number' || !Number.isFinite(body.price) || body.price < 0) {
      errors.push('price must be a number of 0 or more');
    }
  }

  if (has('reorderLevel')) {
    if (!Number.isInteger(body.reorderLevel) || body.reorderLevel < 0) {
      errors.push('reorderLevel must be a whole number of 0 or more');
    }
  }

  if (has('active') && typeof body.active !== 'boolean') {
    errors.push('active must be true or false');
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

module.exports = {
  isValidObjectId,
  normalizeSku,
  validateProductInput
};
