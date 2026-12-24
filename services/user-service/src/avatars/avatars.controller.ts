import {
  CallHandler,
  Controller,
  Delete,
  ExecutionContext,
  Get,
  HttpCode,
  HttpException,
  Injectable,
  NestInterceptor,
  Param,
  Put,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { catchError } from 'rxjs';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { badRequest, notFound, payloadTooLarge } from '../common/errors.js';
import { avatarUrl } from './avatar-image.js';
import { AvatarStorage } from './avatar-storage.js';
import { AvatarsService } from './avatars.service.js';

const MAX_BYTES = Number(process.env.AVATAR_MAX_BYTES) || 2 * 1024 * 1024;
const ONE_DAY_MS = 86_400_000;

const avatarMissing = () => badRequest('avatar_missing', 'Send the picture as multipart form data, in one field named "file".');

/** gives the upload errors (file too large, wrong field name, broken form) our own codes */
@Injectable()
class UploadErrors implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(
      catchError((err) => {
        const status = err instanceof HttpException ? err.getStatus() : 0;
        if (status === 413) {
          throw payloadTooLarge('avatar_too_large', `The picture can be at most ${MAX_BYTES} bytes.`, { maxBytes: MAX_BYTES });
        }
        throw status === 400 ? avatarMissing() : err;
      }),
    );
  }
}

@Controller()
export class AvatarsController {
  constructor(
    private readonly avatars: AvatarsService,
    private readonly storage: AvatarStorage,
  ) {}

  // no storage option: the file stays in memory, at most MAX_BYTES
  @Put('me/avatar')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(UploadErrors, FileInterceptor('file', { limits: { fileSize: MAX_BYTES, files: 1 } }))
  async replace(@CurrentUser('sub') userId: string, @UploadedFile() file?: { buffer: Buffer }) {
    if (!file) throw avatarMissing();
    return { avatarUrl: avatarUrl(await this.avatars.replace(userId, file.buffer)) };
  }

  @Delete('me/avatar')
  @UseGuards(JwtAuthGuard)
  @HttpCode(204)
  async remove(@CurrentUser('sub') userId: string) {
    await this.avatars.remove(userId);
  }

  // public, and without the token check: <img> tags send no token
  @Get('avatars/:file')
  async read(@Param('file') name: string, @Res() res: Response) {
    const found = this.storage.locate(name);
    const missing = () => notFound('avatar_not_found', 'There is no such picture.');
    if (!found) throw missing();
    await new Promise<void>((resolve, reject) =>
      res.sendFile(found.file, { root: found.root, maxAge: ONE_DAY_MS }, (err: any) => {
        if (!err || res.headersSent) resolve();   // headersSent: the browser disconnected during the download
        else reject(err.status === 404 ? missing() : err);
      }),
    );
  }
}
