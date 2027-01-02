const {
  isValidCategoryId,
  cleanName,
  normalizeName,
  validateCategoryInput
} = require('../src/services/category.validator');

describe('category names', () => {
  test.each(['Drinks', ' drinks ', 'DRINKS', '\tDrinks\n'])('%j normalises to drinks', (name) => {
    expect(normalizeName(name)).toBe('drinks');
  });

  test('repeated spaces inside a name are collapsed but case is kept', () => {
    expect(cleanName('  Office   Equipment ')).toBe('Office Equipment');
  });
});

describe('isValidCategoryId', () => {
  test('accepts a 24 character hex string', () => {
    expect(isValidCategoryId('507f1f77bcf86cd799439011')).toBe(true);
  });

  test.each(['abc', 'twelve chars', '', 123, null, undefined])('rejects %p', (id) => {
    expect(isValidCategoryId(id)).toBe(false);
  });
});

describe('validateCategoryInput', () => {
  test('description is optional', () => {
    expect(validateCategoryInput({ name: 'Drinks' })).toEqual({ valid: true, errors: [] });
  });

  test('accepts values exactly at the limits', () => {
    const body = { name: 'a'.repeat(60), description: 'b'.repeat(300) };
    expect(validateCategoryInput(body).valid).toBe(true);
  });

  test.each([
    [{}, 'name is required'],
    [{ name: '   ' }, 'name is required'],
    [{ name: 42 }, 'name is required'],
    [{ name: { $ne: null } }, 'name is required'],
    [{ name: 'a'.repeat(61) }, 'name must be 60 characters or fewer'],
    [{ name: 'Drinks', description: 5 }, 'description must be text'],
    [{ name: 'Drinks', description: 'b'.repeat(301) }, 'description must be 300 characters or fewer'],
    [{ name: 'Drinks', active: false }, 'These fields cannot be set: active'],
    [[], 'Request body must be an object']
  ])('rejects %j', (body, message) => {
    const result = validateCategoryInput(body);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain(message);
  });

  test('an update can leave the name out but not blank it', () => {
    expect(validateCategoryInput({ description: 'Hot and cold' }, { partial: true }).valid).toBe(true);
    expect(validateCategoryInput({ name: '' }, { partial: true }).valid).toBe(false);
  });

  test('active can be true on an update only', () => {
    expect(validateCategoryInput({ active: true }, { partial: true }).valid).toBe(true);
    expect(validateCategoryInput({ active: false }, { partial: true }).valid).toBe(false);
    expect(validateCategoryInput({ active: 'true' }, { partial: true }).valid).toBe(false);
    expect(validateCategoryInput({ name: 'Drinks', active: true }).valid).toBe(false);
  });

  test('an update needs at least one field', () => {
    expect(validateCategoryInput({}, { partial: true }).errors).toEqual(['No fields to update']);
  });
});
