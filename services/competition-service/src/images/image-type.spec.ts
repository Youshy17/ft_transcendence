import { describe, expect, it } from 'vitest';
import { imageType } from './image-type.js';

const bytes = (hex: string, rest = 16) => Buffer.concat([Buffer.from(hex, 'hex'), Buffer.alloc(rest)]);

describe('imageType', () => {
  it('reads PNG, JPEG and WebP from their first bytes', () => {
    expect(imageType(bytes('89504e470d0a1a0a'))).toBe('image/png');
    expect(imageType(bytes('ffd8ffe0'))).toBe('image/jpeg');
    expect(imageType(Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP', 'latin1'), Buffer.alloc(8)]))).toBe('image/webp');
  });

  it('refuses everything else, SVG and GIF included', () => {
    expect(imageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(imageType(Buffer.from('GIF89a\0\0\0\0'))).toBeNull();
    expect(imageType(Buffer.from('hello'))).toBeNull();
    expect(imageType(Buffer.alloc(0))).toBeNull();
  });

  it('does not trust a RIFF file that is not WebP', () => {
    expect(imageType(Buffer.concat([Buffer.from('RIFF\0\0\0\0WAVE', 'latin1'), Buffer.alloc(8)]))).toBeNull();
  });
});
