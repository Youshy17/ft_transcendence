import { CallHandler, ExecutionContext, HttpException, NestInterceptor } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { badRequest, payloadTooLarge } from '../common/errors.js';

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const COVER_MAX_BYTES = 4 * 1024 * 1024; // Caddy takes at most 5 MB per request

export const imageMissing = () =>
  badRequest('image_missing', 'Send the picture as multipart form data, in one field named "file".');

/**
 * Reads one picture from the "file" field, kept in memory (at most maxBytes), and gives the upload errors our
 * own codes. Only errors from reading the form are caught here: those of the route itself (a bad id...) go through.
 */
export class ImageUpload implements NestInterceptor {
  private readonly reader: NestInterceptor;

  constructor(private readonly maxBytes: number) {
    const Reader = FileInterceptor('file', { limits: { fileSize: maxBytes, files: 1 } });
    this.reader = new Reader();
  }

  async intercept(ctx: ExecutionContext, next: CallHandler) {
    try {
      return await this.reader.intercept(ctx, next);
    } catch (err) {
      const status = err instanceof HttpException ? err.getStatus() : 0;
      if (status === 413) {
        throw payloadTooLarge('image_too_large', `The picture can be at most ${this.maxBytes} bytes.`, { maxBytes: this.maxBytes });
      }
      throw status === 400 ? imageMissing() : err;
    }
  }
}
