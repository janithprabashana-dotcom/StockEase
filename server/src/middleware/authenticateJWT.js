
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const authenticateJWT = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication token is required.'
        }
      });
    }

    const token = authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Invalid authentication token.'
        }
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.sub);

    if (!user || !user.active) {
      return res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'User account is unavailable.'
        }
      });
    }

    // Shared contract: { id, role }
    req.user = {
      id: user._id.toString(),
      role: user.role
    };

    next();

  } catch (_error) {
    return res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Invalid or expired authentication token.'
      }
    });
  }
};

module.exports = authenticateJWT;
