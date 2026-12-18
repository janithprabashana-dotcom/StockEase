const mongoose = require('mongoose');

function isValidObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value);
}

function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

function validatePlaceOrderInput(body) {
  const errors = [];

  if (!body || typeof body !== 'object') {
    errors.push('Request body must be an object');
    return { valid: false, errors };
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    errors.push('items must be a non-empty array');
    return { valid: false, errors };
  }

  const seen = new Set();
  const duplicateProductIds = [];

  body.items.forEach((item, index) => {
    if (!item || typeof item !== 'object') {
      errors.push(`items[${index}] must be an object`);
      return;
    }

    if (!isValidObjectId(item.productId)) {
      errors.push(`items[${index}].productId must be a valid ObjectId`);
      return;
    }

    if (!isPositiveInteger(item.quantity)) {
      errors.push(`items[${index}].quantity must be a positive integer`);
    }

    const idString = String(item.productId);
    if (seen.has(idString)) {
      duplicateProductIds.push(idString);
    }
    seen.add(idString);
  });

  if (duplicateProductIds.length > 0) {
    errors.push('Duplicate productId entries are not allowed');
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

function validateStatusUpdateInput(body) {
  const errors = [];

  if (!body || typeof body !== 'object') {
    errors.push('Request body must be an object');
    return { valid: false, errors };
  }

  if (typeof body.status !== 'string' || body.status.trim() === '') {
    errors.push('status is required');
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

module.exports = {
  isValidObjectId,
  isPositiveInteger,
  validatePlaceOrderInput,
  validateStatusUpdateInput
};