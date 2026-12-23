import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateUserDto } from '../users/dto/create-user.dto.js';
import { CreatePlayerProfileDto } from '../players/dto/create-player-profile.dto.js';
import { UpdatePlayerProfileDto } from '../players/dto/update-player-profile.dto.js';
import { isBirthDate } from './decorators/is-birth-date.decorator.js';
import { knownRoles, savedRoles } from './roles.js';

describe('roles', () => {
  it('keeps known roles, once each', () => {
    expect(knownRoles(['admin', 'user', 'admin', 'organizer', 'moderator', 'player'])).toEqual(['admin', 'organizer', 'player']);
  });
  it('ignores anything that is not an array, and the old manager', () => {
    for (const bad of [undefined, null, 'admin', {}, 3]) expect(knownRoles(bad)).toEqual([]);
    expect(knownRoles(['manager'])).toEqual([]);
  });
  it('a request runs with the roles of an active profile only', () => {
    expect(savedRoles({ isActive: true, roles: ['player', 'organizer'] })).toEqual(['player', 'organizer']);
    expect(savedRoles({ isActive: false, roles: ['admin'] })).toEqual([]);
    expect(savedRoles(null)).toEqual([]);
  });
});

describe('isBirthDate', () => {
  const today = new Date('2026-12-10T12:00:00Z');
  // 2014-12-10: 12 today; 1905-12-11: 120, and 121 tomorrow
  it.each(['2014-12-10', '1905-12-11', '2000-02-29'])('accepts %s', (d) => expect(isBirthDate(d, today)).toBe(true));
  // 2014-12-11: 11, and 12 tomorrow; 1905-12-10: 121 today
  it.each(['2014-12-11', '1905-12-10', '2026-12-10', '2026-12-11', '1899-12-31', '2001-02-29', '2000-13-01', '2000-W10-1', '01/02/2000', '', null, 20000101])(
    'refuses %s',
    (d) => expect(isBirthDate(d, today)).toBe(false),
  );
  it('born on 29 February, the birthday is on 1 March in other years', () => {
    expect(isBirthDate('1904-02-29', new Date('2025-02-28T12:00:00Z'))).toBe(true); // still 120
    expect(isBirthDate('1904-02-29', new Date('2025-03-01T12:00:00Z'))).toBe(false); // 121
  });
});

describe('names', () => {
  // the rule of CreateUserDto, read from its metadata so the test follows the code
  const rule = (name: string) => validateSync(plainToInstance(CreateUserDto, { firstName: name })).some((e) => e.property === 'firstName');
  it.each(['Ana', 'Jean-Luc', 'Mary Ann', "O'Brien", 'D’Angelo', 'Zoë', 'Nguyễn', 'محمد', 'Ἀλέξανδρος', '  Ana   Maria '])(
    'accepts %s',
    (name) => expect(rule(name)).toBe(false),
  );
  it.each(['Ana2', 'Ana_Maria', 'Ana--Maria', 'Ana -Maria', "Ana''s", '-Ana', 'Ana-', "'Ana", 'St. John', 'Ana😀', '́Ana', ''])(
    'refuses %s',
    (name) => expect(rule(name)).toBe(true),
  );
});

describe('player gender', () => {
  const refused = (Dto: new () => object, body: object) =>
    validateSync(plainToInstance(Dto, body)).some((e) => e.property === 'gender');
  it('a new player profile needs male or female', () => {
    expect(refused(CreatePlayerProfileDto, { gender: 'male' })).toBe(false);
    expect(refused(CreatePlayerProfileDto, { gender: 'female' })).toBe(false);
    for (const body of [{}, { gender: null }, { gender: 'other' }, { gender: 'Male' }]) {
      expect(refused(CreatePlayerProfileDto, body)).toBe(true);
    }
  });
  it('a change may leave it out, but cannot set it back to null', () => {
    expect(refused(UpdatePlayerProfileDto, {})).toBe(false);
    expect(refused(UpdatePlayerProfileDto, { gender: 'female' })).toBe(false);
    expect(refused(UpdatePlayerProfileDto, { gender: null })).toBe(true);
  });
});
