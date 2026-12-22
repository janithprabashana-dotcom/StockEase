
const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Safe user response - never expose passwordHash
const safeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.emailNormalized,
  role: user.role,
  active: user.active
});

// Register customer
exports.register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !name.trim() ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Valid name, email and password are required.'
        }
      });
    }

    const emailNormalized = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalized)) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Please provide a valid email address.'
        }
      });
    }

    const passwordBytes = Buffer.byteLength(password, 'utf8');

    if (passwordBytes < 8 || passwordBytes > 72) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Password must be between 8 and 72 bytes.'
        }
      });
    }

    const existingUser = await User.findOne({ emailNormalized });

    if (existingUser) {
      return res.status(409).json({
        error: {
          code: 'DUPLICATE_EMAIL',
          message: 'An account with this email already exists.'
        }
      });
    }

    const user = await User.create({
      name: name.trim(),
      emailNormalized,
      passwordHash: password,
      role: 'customer'
    });

    return res.status(201).json({
      data: {
        user: safeUser(user)
      }
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        error: {
          code: 'DUPLICATE_EMAIL',
          message: 'An account with this email already exists.'
        }
      });
    }

    console.error('Registration error:', error.message);

    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to register user.'
      }
    });
  }
};

// Login
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Email and password are required.'
        }
      });
    }

    const emailNormalized = email.trim().toLowerCase();

    const user = await User.findOne({ emailNormalized })
      .select('+passwordHash');

    if (!user || !user.active) {
      return res.status(401).json({
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password.'
        }
      });
    }

    const passwordMatches = await user.comparePassword(password);

    if (!passwordMatches) {
      return res.status(401).json({
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password.'
        }
      });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is not configured.');
    }

    const token = jwt.sign(
      { role: user.role },
      process.env.JWT_SECRET,
      {
        subject: user._id.toString(),
        expiresIn: process.env.JWT_EXPIRES_IN || '1d'
      }
    );

    return res.status(200).json({
      data: {
        token,
        user: safeUser(user)
      }
    });

  } catch (error) {
    console.error('Login error:', error.message);

    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to log in.'
      }
    });
  }
};

// Get currently authenticated user's profile
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);

    if (!user || !user.active) {
      return res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'User account is unavailable.'
        }
      });
    }

    return res.status(200).json({
      data: safeUser(user)
    });

  } catch (error) {
    console.error('Get current user error:', error.message);

    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unable to retrieve user profile.'
      }
    });
  }
};
