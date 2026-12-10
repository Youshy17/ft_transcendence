import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { errorBody } from '../errors.js';

/** code used when an exception has no snake_case code of its own */
const DEFAULT_CODES: Record<number, string> = {
  400: 'invalid_input',
  401: 'invalid_token',
  403: 'forbidden',
  404: 'not_found',
  405: 'method_not_allowed',
  409: 'conflict',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  422: 'unprocessable',
  429: 'rate_limited',
  503: 'dependency_unavailable',
};
const CODE = /^[a-z][a-z0-9_]*$/;

/**
 * Every error leaves the API as { statusCode, error, message, details? } (platform contracts),
 * including the ones Nest and Express throw themselves (unknown route, bad JSON, bad UUID...).
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    const body = this.toBody(exception);
    if (body.statusCode >= 500 && !(exception instanceof HttpException)) {
      this.logger.error(exception?.message ?? String(exception), exception?.stack);
    }
    if (res.headersSent) return;
    res.status(body.statusCode).json(body);
  }

  private toBody(exception: any) {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw = exception.getResponse() as any;
      if (typeof raw === 'object' && CODE.test(raw.error ?? '')) return raw;
      const message = typeof raw === 'string' ? raw : raw.message;
      return errorBody(
        status,
        DEFAULT_CODES[status] ?? 'error',
        Array.isArray(message) ? message.join('; ') : (message ?? exception.message),
      );
    }
    // Postgres refuses text with a NUL character: that is bad input, not a crash
    if (exception?.driverError?.code === '22021') {
      return errorBody(400, 'invalid_input', 'The request contains characters that are not allowed.');
    }
    // body-parser errors (broken JSON, body too large) are plain errors with a 4xx status
    const status = exception?.status ?? exception?.statusCode;
    if (Number.isInteger(status) && status >= 400 && status < 500) {
      return errorBody(status, DEFAULT_CODES[status] ?? 'invalid_input', exception.message);
    }
    return errorBody(500, 'internal_error', 'Something went wrong on our side.');
  }
}
