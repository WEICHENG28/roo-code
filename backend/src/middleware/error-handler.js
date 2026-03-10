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

  if (err) {
    // eslint-disable-next-line no-console
    console.error('[error-handler]', {
      method: req.method,
      url: req.originalUrl,
      code: err.code || null,
      statusCode: err.statusCode || err.status || null,
      message: err.message || null,
      stack: err.stack || null
    });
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

  if (err?.code === 'ECONNREFUSED' || err?.code === '57P01' || err?.code === 'ENOTFOUND') {
    return res.status(503).json({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database is unavailable. Please ensure PostgreSQL is running and DATABASE_URL is correct.',
        details: {
          db_error_code: err.code,
          db_error_message: err.message || null
        },
        request_id: req.requestId || null
      }
    });
  }

  const status = err.statusCode || err.status || 500;
  const code = status >= 500 ? 'INTERNAL_ERROR' : (err.code || 'INTERNAL_ERROR');
  const message = err.message || 'Internal server error';
  const isDev = process.env.NODE_ENV !== 'production';

  const pgDetails = err
    ? {
        pg_code: err.code || null,
        pg_detail: err.detail || null,
        pg_schema: err.schema || null,
        pg_table: err.table || null,
        pg_column: err.column || null,
        pg_constraint: err.constraint || null
      }
    : null;

  const details = err.details || (isDev ? pgDetails : null);

  return res.status(status).json({
    error: {
      code,
      message,
      details,
      ...(isDev && err?.stack ? { stack: err.stack } : {}),
      request_id: req.requestId || null
    }
  });
}

module.exports = {
  notFoundHandler,
  errorHandler
};

