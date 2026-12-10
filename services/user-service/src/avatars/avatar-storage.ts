import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DEFAULT_AVATAR, isAvatarFile } from './avatar-image.js';

const ASSETS = path.resolve(__dirname, '../../assets');   // same place from src/ and dist/

/** the uploaded pictures, in AVATAR_DIR (a Docker volume) */
@Injectable()
export class AvatarStorage implements OnModuleInit {
  private readonly logger = new Logger(AvatarStorage.name);
  private readonly dir = path.resolve(process.env.AVATAR_DIR ?? '/data/avatars');

  async onModuleInit() {
    await mkdir(this.dir, { recursive: true });
  }

  write(file: string, data: Buffer): Promise<void> {
    return writeFile(path.join(this.dir, file), data);
  }

  /** a file that can't be removed is only wasted space: logged, never an error for the user */
  async remove(file: string): Promise<void> {
    await rm(path.join(this.dir, file), { force: true }).catch((err) => this.logger.warn(`${file} not removed: ${err.message}`));
  }

  /** where a public name is on the disk, or null for a name that is not ours */
  locate(name: string): { root: string; file: string } | null {
    if (name === DEFAULT_AVATAR) return { root: ASSETS, file: 'default-avatar.png' };
    return isAvatarFile(name) ? { root: this.dir, file: name } : null;
  }
}
