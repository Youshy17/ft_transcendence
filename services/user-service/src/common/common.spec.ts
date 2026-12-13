import { describe, expect, it } from 'vitest';
import { isBirthDate } from './decorators/is-birth-date.decorator.js';
import { knownRoles, rolesToStore } from './roles.js';

describe('roles', () => {
  it('keeps known roles, once each', () => {
    expect(knownRoles(['admin', 'user', 'admin', 'player'])).toEqual(['admin', 'player']);
  });
  it('ignores anything that is not an array', () => {
    for (const bad of [undefined, null, 'admin', {}, 3]) expect(knownRoles(bad)).toEqual([]);
  });
  it('saves player when the token has no known role', () => {
    expect(rolesToStore(['user'])).toEqual(['player']);
    expect(rolesToStore(undefined)).toEqual(['player']);
    expect(rolesToStore(['manager'])).toEqual(['manager']);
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
