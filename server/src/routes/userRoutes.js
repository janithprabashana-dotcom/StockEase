
const express = require('express');
const router = express.Router();

const {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  deactivateUser
} = require('../controllers/userController');

const authenticateJWT = require('../middleware/authenticateJWT');
const requireRole = require('../middleware/requireRole');

// All user management routes require authentication
router.use(authenticateJWT);

// Admin-only user management
router.get('/', requireRole('admin'), getAllUsers);
router.get('/:id', requireRole('admin'), getUserById);
router.post('/', requireRole('admin'), createUser);
router.patch('/:id', requireRole('admin'), updateUser);
router.delete('/:id', requireRole('admin'), deactivateUser);

module.exports = router;
