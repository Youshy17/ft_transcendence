'use strict';

class AppError extends Error {
  constructor(statusCode, code, message, details = {}) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function errorBody(statusCode, error, message, details = {}) {
  return { statusCode, error, message, details };
}

function invalid(fields) {
  return new AppError(400, 'invalid_input', 'Invalid input.', { fields });
}

function dependency(name) {
  return new AppError(503, 'dependency_unavailable', 'Dependency unavailable.', { dependency: name });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof AppError) {
    return res.status(err.statusCode).json(errorBody(err.statusCode, err.code, err.message, err.details));
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json(errorBody(400, 'invalid_input', 'Invalid JSON.', { fields: { body: 'Invalid JSON' } }));
  }
  req.log?.error({ name: err.name }, 'unhandled error');
  return res.status(500).json(errorBody(500, 'internal_error', 'Internal server error.'));
}

module.exports = { AppError, errorBody, invalid, dependency, errorHandler };
