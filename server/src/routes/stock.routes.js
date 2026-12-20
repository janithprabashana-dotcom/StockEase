const express = require('express');
const controller = require('../controllers/stock.controller');
const { requireAuth, requireRole } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.use(requireAuth, requireRole('staff', 'admin'));

router.get('/', asyncHandler(controller.getStock));
router.get('/movements', asyncHandler(controller.getMovements));
router.post('/adjustments', asyncHandler(controller.createAdjustment));
router.post('/movements/:id/reverse', asyncHandler(controller.reverseMovement));

module.exports = router;
