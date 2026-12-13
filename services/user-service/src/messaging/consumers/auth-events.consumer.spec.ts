import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { BadMessageError } from '../rabbit.service.js';
import { parseRoleChanged } from './auth-events.consumer.js';

const id = '3f0c2b1e-9c1d-4a52-8f0e-0c1f5f1f2a3b';
const event = { eventId: id, v: 1, userId: id, role: ['admin'], changedById: id };

describe('parseRoleChanged', () => {
  it('accepts the contract event', () => {
    expect(parseRoleChanged(event)).toMatchObject({ eventId: id, userId: id, role: ['admin'] });
  });
  it.each([
    ['null', null],
    ['an array', []],
    ['no event id', { ...event, eventId: undefined }],
    ['a bad user id', { ...event, userId: '7' }],
    ['a role that is not a list', { ...event, role: 'admin' }],
  ])('refuses %s', (_name, raw) => expect(() => parseRoleChanged(raw)).toThrow(BadMessageError));
});
