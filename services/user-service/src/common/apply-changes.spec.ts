import { expect, it } from 'vitest';
import { applyChanges } from './apply-changes.js';

it('returns only the fields that really changed', () => {
  const user = { firstName: 'Ana', bio: 'hi', username: 'ana' };
  expect(applyChanges(user, { firstName: 'Ana', bio: null, username: undefined })).toEqual(['bio']);
  expect(user).toEqual({ firstName: 'Ana', bio: null, username: 'ana' });
});
