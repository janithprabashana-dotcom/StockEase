const mongoose = require('mongoose');
const User = require('../models/User');

const validRoles = ['customer', 'staff', 'admin'];

const safeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.emailNormalized,
  role: user.role,
  active: user.active
});

const validId = (id) => mongoose.isValidObjectId(id);

// Get all users (admin only)
exports.getAllUsers = async (req, res) => {
  try {
    const users = await User.find()
      .select('name emailNormalized role active createdAt updatedAt');

    return res.status(200).json({
      data: {
        users: users.map(safeUser),
        count: users.length
      }
    });
  } catch (error) {
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to retrieve users.'
      }
    });
  }
};

// Get one user (admin only under the agreed API contract)
exports.getUserById = async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid user ID.'
        }
      });
    }

    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'User not found.'
        }
      });
    }

    return res.status(200).json({ data: safeUser(user) });
  } catch (error) {
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to retrieve user.'
      }
    });
  }
};

// Create a user (admin only)
exports.createUser = async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof email !== 'string' ||
      !email.trim() ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Valid name, email and password are required.'
        }
      });
    }

    if (password.length < 8 || password.length > 72) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Password must be between 8 and 72 characters.'
        }
      });
    }

    if (role !== undefined && !validRoles.includes(role)) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid user role.'
        }
      });
    }

    const emailNormalized = email.trim().toLowerCase();

    const existingUser = await User.findOne({ emailNormalized });

    if (existingUser) {
      return res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'Email already registered.'
        }
      });
    }

    const user = await User.create({
      name: name.trim(),
      emailNormalized,
      passwordHash: password,
      role: role || 'customer'
    });

    return res.status(201).json({
      data: { user: safeUser(user) }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'Email already registered.'
        }
      });
    }

    if (error.name === 'ValidationError') {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid user details.'
        }
      });
    }

    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to create user.'
      }
    });
  }
};

// Update user (admin only)
exports.updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, role, active } = req.body;

    if (!validId(id)) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid user ID.'
        }
      });
    }

    if (
      name === undefined &&
      role === undefined &&
      active === undefined
    ) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'No update fields provided.'
        }
      });
    }

    if (name !== undefined && (
      typeof name !== 'string' || !name.trim()
    )) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Name must be a non-empty string.'
        }
      });
    }

    if (role !== undefined && !validRoles.includes(role)) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid user role.'
        }
      });
    }

    if (active !== undefined && typeof active !== 'boolean') {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Active must be true or false.'
        }
      });
    }

    const existingUser = await User.findById(id);

    if (!existingUser) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'User not found.'
        }
      });
    }

    const removingAdmin =
      existingUser.role === 'admin' &&
      existingUser.active &&
      (role !== undefined && role !== 'admin' ||
       active === false);

    if (removingAdmin) {
      const activeAdminCount = await User.countDocuments({
        role: 'admin',
        active: true
      });

      if (activeAdminCount <= 1) {
        return res.status(400).json({
          error: {
            code: 'LAST_ADMIN',
            message: 'The last active admin cannot be demoted or deactivated.'
          }
        });
      }
    }

    // Prevent an admin from changing their own role.
    if (
      req.user.id === id &&
      role !== undefined &&
      role !== existingUser.role
    ) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'You cannot change your own role.'
        }
      });
    }

    const updates = {};

    if (name !== undefined) updates.name = name.trim();
    if (role !== undefined) updates.role = role;
    if (active !== undefined) updates.active = active;

    const user = await User.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true
    });

    return res.status(200).json({
      data: { user: safeUser(user) }
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid user details.'
        }
      });
    }

    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to update user.'
      }
    });
  }
};

// Deactivate user (admin only)
exports.deactivateUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (!validId(id)) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid user ID.'
        }
      });
    }

    const existingUser = await User.findById(id);

    if (!existingUser) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'User not found.'
        }
      });
    }

    if (existingUser.role === 'admin' && existingUser.active) {
      const activeAdminCount = await User.countDocuments({
        role: 'admin',
        active: true
      });

      if (activeAdminCount <= 1) {
        return res.status(400).json({
          error: {
            code: 'LAST_ADMIN',
            message: 'The last active admin cannot be deactivated.'
          }
        });
      }
    }

    const user = await User.findByIdAndUpdate(
      id,
      { active: false },
      { new: true, runValidators: true }
    );

    return res.status(200).json({
      data: { user: safeUser(user) }
    });
  } catch (error) {
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to deactivate user.'
      }
    });
  }
};