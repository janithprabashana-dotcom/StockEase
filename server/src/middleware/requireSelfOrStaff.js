
const requireSelfOrStaff = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication required.'
      }
    });
  }

  const requestedUserId = req.params.id || req.params.userId;

  if (
    req.user.id === requestedUserId ||
    req.user.role === 'staff' ||
    req.user.role === 'admin'
  ) {
    return next();
  }

  return res.status(403).json({
    error: {
      code: 'FORBIDDEN',
      message: 'You cannot access another user account.'
    }
  });
};

module.exports = requireSelfOrStaff;
