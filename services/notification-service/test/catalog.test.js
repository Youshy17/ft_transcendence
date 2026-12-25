'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { build } = require('../src/lib/catalog');

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const base = { eventId: '33333333-3333-4333-8333-333333333333', v: 1, occurredAt: '2026-01-01T00:00:00.000Z' };

test('the actor is never told about their own action', () => {
  const r = build('user.friend_request_sent', { ...base, actorId: A, notify: [A, B, B] });
  assert.deepStrictEqual(r.userIds, [B]);
  assert.strictEqual(r.notification.link, '/account/friends');
});

test('events that are not in the catalog are ignored', () => {
  assert.strictEqual(build('user.profile_updated', { ...base, actorId: A, notify: [B] }), null);
});

test('nobody left to tell -> null', () => {
  assert.strictEqual(build('user.user_blocked', { ...base, actorId: A, notify: [A] }), null);
  assert.strictEqual(build('competition.team_updated', { ...base, actorId: A, notify: [A] }), null);
});

test('the envelope is not copied into data', () => {
  const r = build('match.card_given', { ...base, actorId: A, notify: [B], matchId: 'm1', card: 'red', sentOff: true });
  assert.strictEqual(r.notification.title, 'You were sent off');
  assert.strictEqual(r.notification.link, '/matches/m1');
  assert.deepStrictEqual(r.notification.data, { matchId: 'm1', card: 'red', sentOff: true });
});

test('a corrected match tells its players', () => {
  const r = build('match.result_corrected', { ...base, actorId: A, notify: [B], matchId: 'm1', homeScore: 1, awayScore: 0 });
  assert.strictEqual(r.notification.title, 'The result of your match was changed');
  assert.strictEqual(r.notification.link, '/matches/m1');
});

test('goals and cards added by a correction say so', () => {
  const goal = build('match.goal_scored', { ...base, actorId: A, notify: [B], matchId: 'm1', correction: true });
  const card = build('match.card_given', { ...base, actorId: A, notify: [B], matchId: 'm1', card: 'red', sentOff: true, correction: true });
  assert.strictEqual(goal.notification.title, 'Your match record was corrected');
  assert.strictEqual(card.notification.title, 'Your match record was corrected');
});

test('a new champion and a changed next match link to the tournament', () => {
  const champion = build('competition.tournament_winner_changed', { ...base, actorId: A, notify: [B], tournamentId: 't1' });
  const teams = build('competition.fixture_teams_changed', { ...base, actorId: A, notify: [B], tournamentId: 't1' });
  assert.strictEqual(champion.notification.title, 'Your tournament has a new champion');
  assert.strictEqual(teams.notification.title, 'The teams of your next match changed');
  assert.strictEqual(teams.notification.link, '/account/tournaments/t1');
});
