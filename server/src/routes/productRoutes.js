const express = require('express');
const router = express.Router();

const {
  listProducts,
  getProductById,
  createProduct,
  updateProduct,
  deactivateProduct
} = require('../controllers/productController');

const authenticateJWT = require('../middleware/authenticateJWT');
const requireRole = require('../middleware/requireRole');

// The catalogue is public, but logged in staff also see inactive products
const optionalAuth = (req, res, next) => {
  if (!req.headers.authorization) return next();
  return authenticateJWT(req, res, next);
};

router.get('/', optionalAuth, listProducts);
router.get('/:id', optionalAuth, getProductById);
router.post('/', authenticateJWT, requireRole('staff', 'admin'), createProduct);
router.patch('/:id', authenticateJWT, requireRole('staff', 'admin'), updateProduct);
router.delete('/:id', authenticateJWT, requireRole('staff', 'admin'), deactivateProduct);

module.exports = router;
