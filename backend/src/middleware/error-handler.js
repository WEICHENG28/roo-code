function notFoundHandler(req, res) {
  return res.status(404).json({
    error: {
      code: 'RESOURCE_NOT_FOUND',
      message: `Route not found: ${req.method} ${req.originalUrl}`,
      details: null,
      request_id: req.requestId || null
    }
  });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err?.type === 'entity.too.large') {
    return res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds 2 MiB limit',
        details: null,
        request_id: req.requestId || null
      }
    });
  }

  const status = err.statusCode || err.status || 500;
  const code = status >= 500 ? 'INTERNAL_ERROR' : (err.code || 'INTERNAL_ERROR');
  const message = err.message || 'Internal server error';

  return res.status(status).json({
    error: {
      code,
      message,
      details: err.details || null,
      request_id: req.requestId || null
    }
  });
}

module.exports = {
  notFoundHandler,
  errorHandler
};

