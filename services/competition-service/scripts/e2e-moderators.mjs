// Moderators and the league / seeding settings of a tournament.
// Run: node services/competition-service/scripts/e2e-moderators.mjs
import { randomUUID } from 'node:crypto';
import { api, C, check, finish, internal, is, makeAdmin, makePlayer, makePlayers, openTournament, show, tag } from './e2e-lib.mjs';

const admin = makeAdmin();
const [lead, mod, p3] = await makePlayers('md', 3);
const referee = await makePlayer('mdref', { profile: false });
let r;

console.log('\n# settings');
const base = { name: `Set ${tag}`, gender: 'mixed', startDate: new Date(Date.now() + 9e8).toISOString(), registrationDeadline: new Date(Date.now() + 5e8).toISOString() };
r = await api('POST', `${C}/tournaments`, admin.tok, { ...base, format: 'round_robin' });
check('defaults: 1 leg, 3/1/0, random seeding', r.status === 201 && r.body.legs === 1 && r.body.pointsWin === 3 && r.body.pointsDraw === 1 && r.body.pointsLoss === 0 && r.body.seeding === 'random' && r.body.winnerTeamId === null, show(r));
const draftId = r.body.id;
r = await api('POST', `${C}/tournaments`, admin.tok, { ...base, format: 'single_elimination', legs: 2 });
check('knockout with 2 legs -> 422 invalid_legs', is(r, 422, 'invalid_legs'), show(r));
r = await api('POST', `${C}/tournaments`, admin.tok, { ...base, format: 'round_robin', pointsWin: 1, pointsDraw: 1 });
check('win not worth more than a draw -> 422 invalid_points', is(r, 422, 'invalid_points'), show(r));
r = await api('POST', `${C}/tournaments`, admin.tok, { ...base, format: 'round_robin', legs: 2, seeding: 'manual' });
check('league with 2 legs -> 201', r.status === 201 && r.body.legs === 2 && r.body.seeding === 'manual');
r = await api('PATCH', `${C}/tournaments/${r.body.id}`, admin.tok, { format: 'single_elimination' });
check('2-leg league turned into a knockout -> 422', is(r, 422, 'invalid_legs'), show(r));

console.log('\n# moderators');
const tour = await openTournament(admin, { name: `Mod ${tag}` });
const url = `${C}/tournaments/${tour.id}/moderators`;
const asked = (u) => internal('match-service', `http://competition-service:3003/internal/tournaments/${tour.id}/moderators/${u}`).body;
const me = (u, id = tour.id) => api('GET', `${C}/tournaments/${id}/moderators/me`, u?.tok);
const team = (await api('POST', `${C}/tournaments/${tour.id}/teams`, lead.tok, { name: 'Players', inviteUserIds: [mod.id] })).body;
r = await api('POST', url, lead.tok, { userId: mod.id });
check('player cannot add a moderator -> 403', is(r, 403, 'forbidden'));
r = await api('GET', url, lead.tok);
check('player cannot list moderators -> 403', is(r, 403, 'forbidden'));
r = await api('POST', url, admin.tok, { userId: randomUUID() });
check('unknown user -> 404 user_not_found', is(r, 404, 'user_not_found'), show(r));
r = await api('POST', url, admin.tok, { userId: 'x' });
check('bad id -> 400', is(r, 400, 'invalid_input'));
r = await api('POST', url, admin.tok, { userId: lead.id });
check('a player of the tournament -> 409 moderator_is_player', is(r, 409, 'moderator_is_player'), show(r));
check('internal: not a moderator yet', asked(mod.id).isModerator === false);
r = await me(mod);
check('me: not a moderator yet -> 200 false', r.status === 200 && r.body.isModerator === false, show(r));
r = await api('POST', url, admin.tok, { userId: mod.id });
check('admin adds a moderator -> 201', r.status === 201 && r.body.userId === mod.id && r.body.assignedById === admin.id, show(r));
r = await api('POST', url, admin.tok, { userId: referee.id });
check('someone without a player profile can moderate -> 201', r.status === 201, show(r));
r = await api('POST', url, admin.tok, { userId: mod.id });
check('twice -> 409 already_moderator', is(r, 409, 'already_moderator'));
check('internal: isModerator true', asked(mod.id).isModerator === true);

r = await me(mod);
check('me: the moderator -> 200 true', r.status === 200 && r.body.isModerator === true && Object.keys(r.body).length === 1, show(r));
r = await me(referee);
check('me: a moderator without a player profile -> true', r.status === 200 && r.body.isModerator === true, show(r));
r = await me(lead);
check('me: a player of the tournament -> false', r.status === 200 && r.body.isModerator === false, show(r));
r = await me(admin);
check('me: the admin who created it is not on the list -> false', r.status === 200 && r.body.isModerator === false, show(r));
r = await me(mod, randomUUID());
check('me: unknown tournament -> 404', is(r, 404, 'tournament_not_found'), show(r));
r = await me(mod, draftId);
check('me: a draft they cannot see -> 404', is(r, 404, 'tournament_not_found'), show(r));
r = await me(mod, 'x');
check('me: bad id -> 400', is(r, 400, 'invalid_input'), show(r));
r = await me(null);
check('me: no token -> 401', r.status === 401, show(r));
r = await api('GET', url, admin.tok);
check('admin lists 2 moderators', r.status === 200 && r.body.length === 2, show(r));

console.log('\n# a moderator cannot play');
r = await api('GET', `${C}/requests/mine`, mod.tok);
check('their open invite was cancelled', r.body[0]?.status === 'cancelled', show(r));
r = await api('POST', `${C}/tournaments/${tour.id}/teams`, mod.tok, { name: 'Refs' });
check('create a team -> 409 moderator_cannot_play', is(r, 409, 'moderator_cannot_play'), show(r));
r = await api('POST', `${C}/teams/${team.id}/join-requests`, mod.tok, {});
check('ask to join -> 409', is(r, 409, 'moderator_cannot_play'));
r = await api('POST', `${C}/teams/${team.id}/invites`, lead.tok, { userId: mod.id });
check('be invited -> 409', is(r, 409, 'moderator_cannot_play'));
r = await api('POST', `${C}/tournaments/${tour.id}/teams`, p3.tok, { name: 'Other', inviteUserIds: [mod.id] });
check('be invited at team creation -> 409', is(r, 409, 'moderator_cannot_play'));

r = await api('DELETE', `${url}/${mod.id}`, admin.tok);
check('admin removes the moderator -> 204', r.status === 204);
r = await me(mod);
check('me: after removal -> false', r.status === 200 && r.body.isModerator === false, show(r));
r = await api('DELETE', `${url}/${mod.id}`, admin.tok);
check('again -> 404 moderator_not_found', is(r, 404, 'moderator_not_found'));
r = await api('POST', `${C}/teams/${team.id}/join-requests`, mod.tok, {});
check('then they can play', r.status === 201, show(r));
await api('POST', `${C}/tournaments/${tour.id}/cancel`, admin.tok);
r = await api('POST', url, admin.tok, { userId: p3.id });
check('cancelled tournament -> 409 tournament_locked', is(r, 409, 'tournament_locked'));

finish();
