const CREATE_FIELDS = ['name', 'description'];
const UPDATE_FIELDS = [...CREATE_FIELDS, 'active'];
const NAME_MAX = 60;
const DESCRIPTION_MAX = 300;

// Stricter than mongoose's isValid, which also accepts any 12 character string
function isValidCategoryId(value) {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value);
}

// Trims and turns repeated spaces into one
function cleanName(name) {
  return name.trim().replace(/\s+/g, ' ');
}

function normalizeName(name) {
  return cleanName(name).toLowerCase();
}

function validateCategoryInput(body, { partial = false } = {}) {
  const errors = [];

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    errors.push('Request body must be an object');
    return { valid: false, errors };
  }

  const allowedFields = partial ? UPDATE_FIELDS : CREATE_FIELDS;
  const fields = Object.keys(body);
  const unknownFields = fields.filter((key) => !allowedFields.includes(key));

  if (unknownFields.length > 0) {
    errors.push(`These fields cannot be set: ${unknownFields.join(', ')}`);
  }

  if (partial && fields.length === 0) {
    errors.push('No fields to update');
  }

  if (!partial || body.name !== undefined) {
    if (typeof body.name !== 'string' || body.name.trim() === '') {
      errors.push('name is required');
    } else if (cleanName(body.name).length > NAME_MAX) {
      errors.push(`name must be ${NAME_MAX} characters or fewer`);
    }
  }

  if (body.description !== undefined) {
    if (typeof body.description !== 'string') {
      errors.push('description must be text');
    } else if (body.description.trim().length > DESCRIPTION_MAX) {
      errors.push(`description must be ${DESCRIPTION_MAX} characters or fewer`);
    }
  }

  // PATCH can only reactivate. DELETE deactivates, after checking for products.
  if (partial && body.active !== undefined && body.active !== true) {
    errors.push('active can only be set to true, use DELETE to deactivate');
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

module.exports = {
  isValidCategoryId,
  cleanName,
  normalizeName,
  validateCategoryInput
};
