// Runs when express.json() can't parse the request body
function jsonErrorHandler(err, req, res, next) {
  if (err.type !== 'entity.parse.failed') return next(err);

  return res.status(400).json({
    error: { code: 'INVALID_JSON', message: 'Malformed JSON body' }
  });
}

// Catches everything else. Express only treats this as an error handler when
// it has all four parameters.
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  // Other bad requests from Express itself, like a body that is too large
  if (err.expose && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({
      error: { code: 'BAD_REQUEST', message: err.message }
    });
  }

  console.error('Unhandled error:', err);
  return res.status(500).json({
    error: { code: 'INTERNAL', message: 'Internal server error' }
  });
}

module.exports = { jsonErrorHandler, errorHandler };
