import { Controller, Get, Header, Param, ParseUUIDPipe, StreamableFile } from '@nestjs/common';
import { ImagesService } from './images.service.js';

/** Public and without the token check: <img> tags send no token. */
@Controller('images')
export class ImagesController {
  constructor(private readonly images: ImagesService) {}

  // a new upload gets a new id, so a picture never changes and the browser can keep it
  @Get(':id')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  @Header('X-Content-Type-Options', 'nosniff')
  async read(@Param('id', ParseUUIDPipe) id: string) {
    const image = await this.images.read(id);
    return new StreamableFile(image.data, { type: image.contentType, length: image.data.length });
  }
}
