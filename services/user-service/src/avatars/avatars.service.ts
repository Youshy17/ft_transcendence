import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { notFound, unsupportedMediaType } from '../common/errors.js';
import { EventsService } from '../messaging/events.service.js';
import { User } from '../users/entities/users.entity.js';
import { imageExtension } from './avatar-image.js';
import { AvatarStorage } from './avatar-storage.js';

@Injectable()
export class AvatarsService {
  constructor(
    private readonly storage: AvatarStorage,
    private readonly events: EventsService,
  ) {}

  /** write the new file, save its name, then delete the old file: the profile never points to nothing */
  async replace(userId: string, data: Buffer): Promise<string> {
    const ext = imageExtension(data);
    if (!ext) {
      throw unsupportedMediaType('avatar_type_not_allowed', 'The picture must be a PNG, JPEG or WebP image.', {
        allowed: ['png', 'jpeg', 'webp'],
      });
    }
    const file = `${userId}-${randomBytes(4).toString('hex')}.${ext}`;
    await this.storage.write(file, data);
    try {
      await this.save(userId, file);
    } catch (err) {
      await this.storage.remove(file);
      throw err;
    }
    return file;
  }

  /** back to the default picture; nothing happens when there was none */
  remove(userId: string): Promise<void> {
    return this.save(userId, null);
  }

  private async save(userId: string, file: string | null): Promise<void> {
    const old = await this.events.transaction(async (m, emit) => {
      const user = await m.findOne(User, { where: { id: userId, isActive: true }, lock: { mode: 'pessimistic_write' } });
      if (!user) throw notFound('user_not_found', 'User not found.', { userId });
      const previous = user.avatarFile;
      if (previous === file) return null;
      user.avatarFile = file;
      await m.save(user);
      emit('user.profile_updated', { actorId: userId, notify: [userId], data: { userId, fields: ['avatarUrl'] } });
      return previous;
    });
    if (old) await this.storage.remove(old);
  }
}
