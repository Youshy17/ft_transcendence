import { FindOptionsWhere, ILike } from 'typeorm';
import type { User } from '../users/entities/users.entity.js';

/** % and _ are wildcards in SQL, but "_" is an ordinary character in a username */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

/** the word is somewhere in the username, the first name or the last name; no word = everybody */
export function nameSearch(search?: string): FindOptionsWhere<User>[] {
  const word = search?.trim();
  if (!word) return [{}];
  const like = ILike(`%${escapeLike(word)}%`);
  return [{ username: like }, { firstName: like }, { lastName: like }];
}
