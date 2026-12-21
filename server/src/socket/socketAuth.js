const jwt = require('jsonwebtoken');
const User = require('../models/User');

const socketAuth = async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error('Authentication required.'));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.sub);

    if (!user || !user.active) {
      return next(new Error('Invalid or inactive user.'));
    }

    socket.user = {
      id: user._id.toString(),
      role: user.role
    };

    next();
  } catch (error) {
    next(new Error('Invalid or expired token.'));
  }
};

module.exports = socketAuth;