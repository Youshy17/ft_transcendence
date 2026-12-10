/** the real type of an image, from its first bytes; the file name and Content-Type can lie */
export function imageExtension(data: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'jpg';
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export const DEFAULT_AVATAR = 'default.png';

/** <userId>-<8 hex>.<ext>; anything else is never looked up on the disk */
export const isAvatarFile = (name: string) => /^[0-9a-f-]{36}-[0-9a-f]{8}\.(png|jpg|webp)$/.test(name);

/** the address the browser uses; a user without a picture gets the default one */
export const avatarUrl = (file?: string | null) =>
  `${process.env.ROUTE_PREFIX ?? '/api/users'}/avatars/${file ?? DEFAULT_AVATAR}`;
