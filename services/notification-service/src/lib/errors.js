'use strict';

// Every error leaves the API as { statusCode, error, message, details } (platform contract).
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

function notFound(_req, res) {
  res.status(404).json(errorBody(404, 'not_found', 'Route not found.'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json(errorBody(err.statusCode, err.code, err.message, err.details));
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json(errorBody(400, 'invalid_json', 'The request body is not valid JSON.'));
  }
  req.log.error({ err }, 'unhandled error');
  return res.status(500).json(errorBody(500, 'internal_error', 'Something went wrong.'));
}

module.exports = { AppError, notFound, errorHandler };
