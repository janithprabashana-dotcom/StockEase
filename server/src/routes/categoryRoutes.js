const express = require('express');
const router = express.Router();

const {
  listCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deactivateCategory
} = require('../controllers/categoryController');

const authenticateJWT = require('../middleware/authenticateJWT');
const requireRole = require('../middleware/requireRole');

// Every category route is for staff and admins only
router.use(authenticateJWT, requireRole('staff', 'admin'));

router.get('/', listCategories);
router.get('/:id', getCategoryById);
router.post('/', createCategory);
router.patch('/:id', updateCategory);
router.delete('/:id', deactivateCategory);

module.exports = router;
