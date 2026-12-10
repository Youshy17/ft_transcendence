import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

/**
 * One error shape for the whole API, so the front end can switch on `error`:
 * { statusCode, error: 'team_name_taken', message: 'A team named ... already exists.', details? }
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
export const unprocessable = (error: string, message: string, details?: Details) =>
  new UnprocessableEntityException(errorBody(422, error, message, details));

/** true if err is a Postgres unique violation (optionally on one named index) */
export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  if (!(err instanceof QueryFailedError)) return false;
  const driver = (err as any).driverError;
  return driver?.code === '23505' && (!constraint || driver?.constraint === constraint);
}
