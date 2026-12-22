const mongoose = require('mongoose');
const {
  parsePagination,
  validateAdjustmentInput,
  validateMovementQuery
} = require('../src/services/stock.validator');

const productId = new mongoose.Types.ObjectId().toString();

describe('validateAdjustmentInput', () => {
  test('accepts a valid adjustment', () => {
    const result = validateAdjustmentInput({ productId, delta: -3, reason: 'Damaged items removed' });
    expect(result.valid).toBe(true);
  });

  test.each([0, 1.5, '5', null])('rejects delta %p', (delta) => {
    const result = validateAdjustmentInput({ productId, delta, reason: 'Recount' });
    expect(result.errors).toContain('delta must be a non-zero integer');
  });

  test('rejects blank reason', () => {
    const result = validateAdjustmentInput({ productId, delta: 2, reason: '   ' });
    expect(result.errors).toContain('reason is required');
  });

  test('rejects invalid productId', () => {
    const result = validateAdjustmentInput({ productId: 'abc', delta: 2, reason: 'Recount' });
    expect(result.errors).toContain('productId must be a valid ObjectId');
  });
});

describe('validateMovementQuery', () => {
  test('rejects unknown sourceType', () => {
    const result = validateMovementQuery({ sourceType: 'refund' });
    expect(result.valid).toBe(false);
  });
});

describe('parsePagination', () => {
  test('uses defaults and caps limit at 100', () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: 10 });
    expect(parsePagination({ page: '3', limit: '500' })).toEqual({ page: 3, limit: 100 });
  });
});
