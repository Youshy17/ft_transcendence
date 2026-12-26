import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { notFound, unsupportedMediaType } from '../common/errors.js';
import { Image } from './image.entity.js';
import { imageType } from './image-type.js';

const prefix = () => `${process.env.ROUTE_PREFIX ?? '/api/competitions'}/images/`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ImagesService {
  constructor(@InjectRepository(Image) private readonly images: Repository<Image>) {}

  /** saves a picture inside the caller's transaction and returns the address the browser uses */
  async save(m: EntityManager, tournamentId: string, data: Buffer): Promise<string> {
    const contentType = imageType(data);
    if (!contentType) {
      throw unsupportedMediaType('image_type_not_allowed', 'The picture must be a PNG, JPEG or WebP image.', {
        allowed: ['png', 'jpeg', 'webp'],
      });
    }
    const image = await m.save(m.create(Image, { tournamentId, contentType, data }));
    return prefix() + image.id;
  }

  /** deletes the picture behind an address we gave out; a typed link or null does nothing */
  async removeByUrl(m: EntityManager, url: string | null): Promise<void> {
    const id = url?.startsWith(prefix()) ? url.slice(prefix().length) : null;
    if (id && UUID.test(id)) await m.delete(Image, { id });
  }

  async read(id: string): Promise<{ contentType: string; data: Buffer }> {
    const image = await this.images.createQueryBuilder('i').addSelect('i.data').where('i.id = :id', { id }).getOne();
    if (!image) throw notFound('image_not_found', 'There is no such picture.', { imageId: id });
    return image;
  }
}
