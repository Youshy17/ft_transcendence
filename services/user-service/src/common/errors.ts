import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  PayloadTooLargeException,
  UnauthorizedException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

/**
 * One error shape for the whole API, so the front end can switch on `error`:
 * { statusCode, error: 'username_taken', message: 'This username is already taken.', details? }
 */
export function errorBody(
  statusCode: number,
  error: string,
  message: string,
  details?: Record<string, unknown>,
) {
  return details ? { statusCode, error, message, details } : { statusCode, error, message };
}

type Details = Record<string, unknown>;

export const badRequest = (error: string, message: string, details?: Details) =>
  new BadRequestException(errorBody(400, error, message, details));
export const unauthorized = (error: string, message: string, details?: Details) =>
  new UnauthorizedException(errorBody(401, error, message, details));
export const forbidden = (error: string, message: string, details?: Details) =>
  new ForbiddenException(errorBody(403, error, message, details));
export const notFound = (error: string, message: string, details?: Details) =>
  new NotFoundException(errorBody(404, error, message, details));
export const conflict = (error: string, message: string, details?: Details) =>
  new ConflictException(errorBody(409, error, message, details));
export const payloadTooLarge = (error: string, message: string, details?: Details) =>
  new PayloadTooLargeException(errorBody(413, error, message, details));
export const unsupportedMediaType = (error: string, message: string, details?: Details) =>
  new UnsupportedMediaTypeException(errorBody(415, error, message, details));

/** the column(s) of a Postgres unique violation ('username', 'email'...), or null for any other error */
export function duplicateColumn(err: unknown): string | null {
  if (!(err instanceof QueryFailedError)) return null;
  const driver = (err as any).driverError;
  // detail looks like: Key (username)=(ana) already exists.
  return driver?.code === '23505' ? (/^Key \((.+?)\)=/.exec(driver.detail ?? '')?.[1] ?? 'unknown') : null;
}
