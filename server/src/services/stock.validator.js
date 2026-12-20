const mongoose = require('mongoose');
const { SOURCE_TYPES } = require('../models/StockAdjustment');

function isValidObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value);
}

function parsePagination(query) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 100);
  return { page, limit };
}

function validateAdjustmentInput(body) {
  const errors = [];

  if (!body || typeof body !== 'object') {
    errors.push('Request body must be an object');
    return { valid: false, errors };
  }

  if (!isValidObjectId(body.productId)) {
    errors.push('productId must be a valid ObjectId');
  }

  if (!Number.isInteger(body.delta) || body.delta === 0) {
    errors.push('delta must be a non-zero integer');
  }

  if (typeof body.reason !== 'string' || body.reason.trim() === '') {
    errors.push('reason is required');
  } else if (body.reason.trim().length > 200) {
    errors.push('reason must be 200 characters or less');
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

function validateMovementQuery(query) {
  const errors = [];

  if (query.productId !== undefined && !isValidObjectId(query.productId)) {
    errors.push('productId must be a valid ObjectId');
  }

  if (query.sourceType !== undefined && !SOURCE_TYPES.includes(query.sourceType)) {
    errors.push(`sourceType must be one of ${SOURCE_TYPES.join(', ')}`);
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

module.exports = {
  isValidObjectId,
  parsePagination,
  validateAdjustmentInput,
  validateMovementQuery
};
