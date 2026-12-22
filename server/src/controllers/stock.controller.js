const stockService = require('../services/stock.service');
const {
  isValidObjectId,
  parsePagination,
  validateAdjustmentInput,
  validateMovementQuery
} = require('../services/stock.validator');
const AppError = require('../utils/AppError');

function validationError(errors) {
  return new AppError(400, 'VALIDATION_ERROR', 'Invalid request', errors);
}

async function getStock(req, res) {
  const { page, limit } = parsePagination(req.query);
  const lowStock = req.query.lowStock === 'true';

  const { items, total } = await stockService.getStockOverview({ page, limit, lowStock });
  res.json({ data: items, meta: { page, limit, total } });
}

async function getMovements(req, res) {
  const { valid, errors } = validateMovementQuery(req.query);
  if (!valid) throw validationError(errors);

  const { page, limit } = parsePagination(req.query);
  const { items, total } = await stockService.listMovements({
    productId: req.query.productId,
    sourceType: req.query.sourceType,
    page,
    limit
  });
  res.json({ data: items, meta: { page, limit, total } });
}

async function createAdjustment(req, res) {
  const { valid, errors } = validateAdjustmentInput(req.body);
  if (!valid) throw validationError(errors);

  const result = await stockService.adjustStock({
    productId: req.body.productId,
    delta: req.body.delta,
    reason: req.body.reason,
    actorId: req.user.id
  });
  res.status(201).json({ data: result });
}

async function reverseMovement(req, res) {
  if (!isValidObjectId(req.params.id)) {
    throw validationError(['id must be a valid ObjectId']);
  }

  const result = await stockService.reverseMovement({
    movementId: req.params.id,
    actorId: req.user.id
  });
  res.status(201).json({ data: result });
}

module.exports = {
  getStock,
  getMovements,
  createAdjustment,
  reverseMovement
};
