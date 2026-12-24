import { BadRequestException } from '@nestjs/common';

/** Body of every error answer: `{ statusCode, error, message, details? }`. Clients check `error`. */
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
