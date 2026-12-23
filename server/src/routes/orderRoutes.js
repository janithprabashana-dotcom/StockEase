const express = require('express');
const router = express.Router();

const {
  placeOrder,
  listMyOrders,
  getOrderById,
  listAllOrders,
  updateOrderStatus,
  cancelOrder
} = require('../controllers/orderController');

const authenticateJWT = require('../middleware/authenticateJWT');
const requireRole = require('../middleware/requireRole');

router.post('/', authenticateJWT, placeOrder);
router.get('/mine', authenticateJWT, listMyOrders);
router.get('/:id', authenticateJWT, getOrderById);
router.get('/', authenticateJWT, requireRole('staff', 'admin'), listAllOrders);
router.patch('/:id/status', authenticateJWT, requireRole('staff', 'admin'), updateOrderStatus);
router.post('/:id/cancel', authenticateJWT, cancelOrder);

module.exports = router;