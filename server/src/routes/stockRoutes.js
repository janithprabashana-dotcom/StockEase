const express = require('express');
const router = express.Router();

const {
  getStock,
  getSummary,
  getTrend,
  listMovements,
  createAdjustment,
  reverseMovement
} = require('../controllers/stockController');

const authenticateJWT = require('../middleware/authenticateJWT');
const requireRole = require('../middleware/requireRole');

router.use(authenticateJWT, requireRole('staff', 'admin'));

router.get('/', getStock);
router.get('/summary', getSummary);
router.get('/trend', getTrend);
router.get('/movements', listMovements);
router.post('/adjustments', createAdjustment);
router.post('/movements/:id/reverse', reverseMovement);

module.exports = router;
