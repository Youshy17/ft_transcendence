import { describe, expect, it } from 'vitest';
import { avatarUrl, imageExtension, isAvatarFile } from './avatar-image.js';

describe('imageExtension', () => {
  it.each([
    ['png', Buffer.from('89504e470d0a1a0a0000', 'hex')],
    ['jpg', Buffer.from('ffd8ffe000104a46', 'hex')],
    ['webp', Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 ', 'latin1')],
  ])('recognises %s', (ext, data) => expect(imageExtension(data)).toBe(ext));
  it.each([
    ['an empty file', Buffer.alloc(0)],
    ['a gif', Buffer.from('GIF89a')],
    ['an svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ['a wav (also RIFF)', Buffer.from('RIFF\x10\x00\x00\x00WAVEfmt ', 'latin1')],
    ['half a png header', Buffer.from('89504e47', 'hex')],
  ])('refuses %s', (_name, data) => expect(imageExtension(data)).toBeNull());
});

describe('file names', () => {
  const file = '3f0c2b1e-9c1d-4a52-8f0e-0c1f5f1f2a3b-0011aabb.webp';
  it('accepts our own names only', () => {
    expect(isAvatarFile(file)).toBe(true);
    for (const bad of ['../../etc/passwd', `../${file}`, `${file}/..`, 'x.png', `${file}\n`, file.replace('webp', 'svg')]) {
      expect(isAvatarFile(bad)).toBe(false);
    }
  });
  it('falls back to the default picture', () => {
    expect(avatarUrl(file)).toBe(`/api/users/avatars/${file}`);
    expect(avatarUrl(null)).toBe('/api/users/avatars/default.png');
  });
});
