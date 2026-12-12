'use strict';

class ApiError extends Error {
  constructor(statusCode, code, message, details = {}) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function invalidInput(fields) {
  return new ApiError(400, 'invalid_input', 'Invalid request input.', { fields });
}

function notFound(_req, res) {
  return res.status(404).json({
    statusCode: 404, error: 'not_found', message: 'Route not found.', details: {},
  });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      statusCode: err.statusCode, error: err.code, message: err.message, details: err.details,
    });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      statusCode: 400, error: 'invalid_input', message: 'Invalid JSON body.', details: { fields: { body: 'Invalid JSON' } },
    });
  }
  if (req.log) req.log.error({ err }, 'unhandled error');
  return res.status(500).json({
    statusCode: 500, error: 'internal_error', message: 'Internal server error.', details: {},
  });
}

module.exports = { ApiError, invalidInput, notFound, errorHandler };
