const categoryService = require('../services/category.service');
const { isValidCategoryId, validateCategoryInput } = require('../services/category.validator');
const parsePagination = require('../utils/pagination');

const STATUS_BY_CODE = {
  NOT_FOUND: 404,
  DUPLICATE_CATEGORY: 409,
  CATEGORY_IN_USE: 409
};

function validationError(res, errors) {
  return res.status(400).json({
    error: {
      code: 'VALIDATION_ERROR',
      message: errors[0],
      details: errors
    }
  });
}

function sendError(res, error, fallbackMessage) {
  const status = STATUS_BY_CODE[error.code];

  if (status) {
    return res.status(status).json({
      error: { code: error.code, message: error.message }
    });
  }

  console.error(fallbackMessage, error.message);
  return res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: fallbackMessage }
  });
}

function emitCategoryChanged(req, category) {
  const io = req.app.get('io');
  if (io) io.to('role:staff').to('role:admin').emit('category:changed', category);
}

exports.listCategories = async (req, res) => {
  const { includeInactive } = req.query;
  const { page, limit, skip } = parsePagination(req.query);

  if (includeInactive !== undefined && !['true', 'false'].includes(includeInactive)) {
    return validationError(res, ['includeInactive must be true or false']);
  }
  if (!Number.isSafeInteger(skip)) {
    return validationError(res, ['page is too large']);
  }

  try {
    const { categories, total } = await categoryService.listCategories({
      includeInactive: includeInactive === 'true',
      skip,
      limit
    });

    return res.status(200).json({ data: categories, meta: { page, limit, total } });
  } catch (error) {
    return sendError(res, error, 'Unable to retrieve categories.');
  }
};

exports.getCategoryById = async (req, res) => {
  if (!isValidCategoryId(req.params.id)) {
    return validationError(res, ['Invalid category id.']);
  }

  try {
    return res.status(200).json({ data: await categoryService.getCategory(req.params.id) });
  } catch (error) {
    return sendError(res, error, 'Unable to retrieve category.');
  }
};

exports.createCategory = async (req, res) => {
  const validation = validateCategoryInput(req.body);
  if (!validation.valid) {
    return validationError(res, validation.errors);
  }

  try {
    const category = await categoryService.createCategory(req.body);
    emitCategoryChanged(req, category);
    return res.status(201).json({ data: category });
  } catch (error) {
    return sendError(res, error, 'Unable to create category.');
  }
};

exports.updateCategory = async (req, res) => {
  if (!isValidCategoryId(req.params.id)) {
    return validationError(res, ['Invalid category id.']);
  }

  const validation = validateCategoryInput(req.body, { partial: true });
  if (!validation.valid) {
    return validationError(res, validation.errors);
  }

  try {
    const category = await categoryService.updateCategory(req.params.id, req.body);
    emitCategoryChanged(req, category);
    return res.status(200).json({ data: category });
  } catch (error) {
    return sendError(res, error, 'Unable to update category.');
  }
};

exports.deactivateCategory = async (req, res) => {
  if (!isValidCategoryId(req.params.id)) {
    return validationError(res, ['Invalid category id.']);
  }

  try {
    const category = await categoryService.deactivateCategory(req.params.id);
    emitCategoryChanged(req, category);
    return res.status(200).json({ data: category });
  } catch (error) {
    return sendError(res, error, 'Unable to deactivate category.');
  }
};
