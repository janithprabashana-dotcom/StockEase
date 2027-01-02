const stockService = require('../services/stock.service');
const {
  isValidObjectId,
  validateAdjustmentInput,
  validateMovementQuery
} = require('../services/stock.validator');
const parsePagination = require('../utils/pagination');

const ERROR_STATUS = {
  PRODUCT_NOT_FOUND: 404,
  NOT_FOUND: 404,
  INSUFFICIENT_STOCK: 409,
  NOT_REVERSIBLE: 409,
  ALREADY_REVERSED: 409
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

function handleError(res, error, label) {
  if (ERROR_STATUS[error.code]) {
    return res.status(ERROR_STATUS[error.code]).json({
      error: {
        code: error.code,
        message: error.message
      }
    });
  }

  console.error(`${label} error:`, error.message);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong. Please try again.'
    }
  });
}

exports.getStock = async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);

  let active;
  if (req.query.active === 'true' || req.query.active === 'false') {
    active = req.query.active === 'true';
  }

  try {
    const { items, total } = await stockService.getStockOverview({
      skip,
      limit,
      lowStock: req.query.lowStock === 'true',
      active
    });

    return res.status(200).json({ data: items, meta: { page, limit, total } });
  } catch (error) {
    return handleError(res, error, 'Stock overview');
  }
};

exports.getSummary = async (req, res) => {
  try {
    const summary = await stockService.getStockSummary();
    return res.status(200).json({ data: summary });
  } catch (error) {
    return handleError(res, error, 'Stock summary');
  }
};

exports.getTrend = async (req, res) => {
  const days = req.query.days === undefined ? 14 : Number(req.query.days);
  if (!Number.isInteger(days) || days < 1 || days > 90) {
    return validationError(res, ['days must be a whole number from 1 to 90']);
  }

  try {
    const trend = await stockService.getMovementTrend(days);
    return res.status(200).json({ data: trend, meta: { days } });
  } catch (error) {
    return handleError(res, error, 'Stock trend');
  }
};

exports.listMovements = async (req, res) => {
  const validation = validateMovementQuery(req.query);
  if (!validation.valid) {
    return validationError(res, validation.errors);
  }

  const { page, limit, skip } = parsePagination(req.query);

  try {
    const { items, total } = await stockService.listMovements({
      productId: req.query.productId,
      sourceType: req.query.sourceType,
      skip,
      limit
    });

    return res.status(200).json({ data: items, meta: { page, limit, total } });
  } catch (error) {
    return handleError(res, error, 'List movements');
  }
};

exports.createAdjustment = async (req, res) => {
  const validation = validateAdjustmentInput(req.body);
  if (!validation.valid) {
    return validationError(res, validation.errors);
  }

  try {
    const result = await stockService.adjustStock({
      productId: req.body.productId,
      delta: req.body.delta,
      reason: req.body.reason,
      actorId: req.user.id
    });

    stockService.emitStockChanged(req.app.get('io'), [result.product]);

    return res.status(201).json({ data: result });
  } catch (error) {
    return handleError(res, error, 'Stock adjustment');
  }
};

exports.reverseMovement = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return validationError(res, ['Invalid movement id.']);
  }

  try {
    const result = await stockService.reverseMovement({
      movementId: req.params.id,
      actorId: req.user.id
    });

    stockService.emitStockChanged(req.app.get('io'), [result.product]);

    return res.status(201).json({ data: result });
  } catch (error) {
    return handleError(res, error, 'Reverse movement');
  }
};
