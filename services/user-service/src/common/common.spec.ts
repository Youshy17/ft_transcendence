import { describe, expect, it } from 'vitest';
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
  it.each(['1900-01-01', '2000-02-29', '2026-12-10'])('accepts %s', (d) => expect(isBirthDate(d, today)).toBe(true));
  it.each(['2026-12-11', '1899-12-31', '2001-02-29', '2000-13-01', '2000-W10-1', '01/02/2000', '', null, 20000101])(
    'refuses %s',
    (d) => expect(isBirthDate(d, today)).toBe(false),
  );
});
