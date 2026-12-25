'use strict';

// Error with the HTTP status, code and details to send to the client.
class AppError extends Error {
  constructor(statusCode, code, message, details = {}) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

// Builds the JSON body used by every error answer.
function errorBody(statusCode, error, message, details = {}) {
  return { statusCode, error, message, details };
}

// Builds the 400 error that lists the invalid fields.
function invalid(fields) {
  return new AppError(400, 'invalid_input', 'Invalid request input.', { fields });
}

// Answers 404 for every unknown route.
function notFound(_req, res) {
  return res.status(404).json(errorBody(404, 'not_found', 'Route not found.'));
}

// Turns any error into a clean JSON answer without leaking internal details.
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }
  if (err instanceof AppError) {
    return res.status(err.statusCode).json(errorBody(err.statusCode, err.code, err.message, err.details));
  }
  if (err.type === 'entity.parse.failed') {
    return res
      .status(400)
      .json(errorBody(400, 'invalid_input', 'Invalid JSON body.', { fields: { body: 'Invalid JSON' } }));
  }
  if (req.log) {
    req.log.error({ err }, 'unhandled error');
  }
  return res.status(500).json(errorBody(500, 'internal_error', 'Internal server error.'));
}

module.exports = { AppError, errorBody, invalid, notFound, errorHandler };
