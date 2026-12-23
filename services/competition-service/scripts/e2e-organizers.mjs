// Organizers create tournaments and run only the ones they created; admins run every tournament.
// Also: the token's "roles" claim is read, the old "role" claim is not.
// Run: node services/competition-service/scripts/e2e-organizers.mjs
import { randomUUID } from 'node:crypto';
import { api, C, check, finish, inDays, internal, is, makeAdmin, makePlayers, show, tag, token } from './e2e-lib.mjs';
import { signed } from '../../user-service/scripts/e2e-lib.mjs';

const admin = makeAdmin();
const organizer = (id = randomUUID()) => ({ id, tok: token('player,organizer', id) });
const [org, other] = [organizer(), organizer()];
const [lead1, lead2, lead3, mod] = await makePlayers('og', 4);
const post = (p, who, body) => api('POST', `${C}${p}`, who.tok, body);
const patch = (p, who, body) => api('PATCH', `${C}${p}`, who.tok, body);
const base = {
  format: 'single_elimination', gender: 'mixed', startDate: inDays(10), registrationDeadline: inDays(5),
  minTeams: 2, maxTeams: 8, minPlayersPerTeam: 1, maxPlayersPerTeam: 5, seeding: 'random',
};
let r;

console.log('\n# roles in the token');
r = await post('/tournaments', { tok: signed({ role: ['admin'] }).tok }, { name: 'x', ...base });
check('the old "role" claim is not read -> 403', is(r, 403, 'forbidden'), show(r));
r = await post('/tournaments', { tok: signed({ roles: ['moderator', 'user'] }).tok }, { name: 'x', ...base });
check('roles this platform does not know are ignored -> 403', is(r, 403, 'forbidden'), show(r));
r = await post('/tournaments', lead1, { name: 'x', ...base });
check('a player cannot create a tournament -> 403', is(r, 403, 'forbidden'), show(r));

console.log('\n# an organizer creates a tournament');
r = await post('/tournaments', org, { name: `Org ${tag}`, ...base });
check('a draft, created by the organizer', r.status === 201 && r.body.status === 'draft' && r.body.createdById === org.id, show(r));
const T = r.body.id, P = `/tournaments/${T}`;
const drafts = async (who) => (await api('GET', `${C}/tournaments?status=draft&search=${encodeURIComponent(`Org ${tag}`)}`, who.tok)).body.total;
check('the organizer and admins see the draft; another organizer and players do not',
  (await drafts(org)) === 1 && (await drafts(admin)) === 1 && (await drafts(other)) === 0 && (await drafts(lead1)) === 0);
r = await api('GET', `${C}${P}`, other.tok);
check('another organizer reading the draft -> 404', is(r, 404, 'tournament_not_found'), show(r));
r = await patch(P, other, { description: 'mine now' });
check('another organizer cannot edit it -> 403 not_tournament_organizer', is(r, 403, 'not_tournament_organizer'), show(r));
r = await patch(P, org, { description: 'Run by an organizer' });
check('the organizer edits it', r.status === 200 && r.body.description === 'Run by an organizer', show(r));
r = await post(`${P}/open`, other);
check('another organizer cannot open it -> 403', is(r, 403, 'not_tournament_organizer'), show(r));
r = await post(`${P}/open`, org);
check('the organizer opens registration', r.status === 200 && r.body.status === 'registration_open', show(r));

console.log('\n# teams');
const team = async (lead, name) => {
  const t = await post(`${P}/teams`, lead, { name });
  if (t.status !== 201) throw new Error(`team ${name}: ${show(t)}`);
  await post(`/teams/${t.body.id}/submit`, lead);
  return t.body.id;
};
const [A, B, D] = [await team(lead1, `OgA ${tag}`), await team(lead2, `OgB ${tag}`), await team(lead3, `OgD ${tag}`)];
r = await post(`/teams/${A}/approve`, lead1);
check('a player cannot approve a team -> 403 forbidden', is(r, 403, 'forbidden'), show(r));
r = await post(`/teams/${A}/approve`, other);
check('another organizer cannot approve it -> 403 not_tournament_organizer', is(r, 403, 'not_tournament_organizer'), show(r));
r = await post(`/teams/${A}/approve`, org);
check('the organizer approves a team', r.status === 200 && r.body.status === 'approved', show(r));
r = await post(`/teams/${B}/reject`, other, { reason: 'no' });
check('another organizer cannot reject one -> 403', is(r, 403, 'not_tournament_organizer'), show(r));
r = await post(`/teams/${B}/reject`, org, { reason: 'Too late' });
check('the organizer rejects one', r.status === 200 && r.body.status === 'rejected', show(r));
r = await post(`/teams/${D}/approve`, admin);
check('an admin still runs every tournament', r.status === 200 && r.body.status === 'approved', show(r));

console.log('\n# moderators and seeds');
r = await post(`${P}/moderators`, other, { userId: mod.id });
check('another organizer cannot add a moderator -> 403', is(r, 403, 'not_tournament_organizer'), show(r));
r = await post(`${P}/moderators`, org, { userId: mod.id });
check('the organizer adds a moderator', r.status === 201 && r.body.userId === mod.id, show(r));
r = await api('GET', `${C}${P}/moderators`, org.tok);
check('and lists them', r.status === 200 && r.body.length === 1, show(r));
r = await api('GET', `${C}${P}/moderators`, other.tok);
check('another organizer cannot list them -> 403', is(r, 403, 'not_tournament_organizer'), show(r));
const asked = (u) => internal('match-service', `http://competition-service:3003/internal/tournaments/${T}/moderators/${u}`).body;
check('for match-service, the organizer moderates their tournament', asked(org.id).isModerator === true && asked(other.id).isModerator === false);
r = await patch(`${P}/seeds`, other, { seeds: [{ teamId: A, seed: 1 }] });
check('another organizer cannot set seeds -> 403', is(r, 403, 'not_tournament_organizer'), show(r));
r = await patch(`${P}/seeds`, org, { seeds: [{ teamId: A, seed: 1 }] });
check('the organizer passes the check (this one has random seeding -> 409)', is(r, 409, 'seeding_not_manual'), show(r));

console.log('\n# start, schedule, result');
r = await post(`${P}/close-registration`, other);
check('another organizer cannot close registration -> 403', is(r, 403, 'not_tournament_organizer'), show(r));
r = await post(`${P}/close-registration`, org);
check('the organizer closes registration', r.status === 200 && r.body.status === 'registration_closed', show(r));
r = await post(`${P}/start`, other);
check('another organizer cannot start it -> 403', is(r, 403, 'not_tournament_organizer'), show(r));
r = await post(`${P}/start`, org);
check('the organizer starts it', r.status === 200 && r.body.status === 'in_progress', show(r));
const [final] = (await api('GET', `${C}${P}/bracket`)).body.rounds[0].fixtures;
r = await patch(`/fixtures/${final.id}/schedule`, other, { scheduledAt: inDays(11) });
check('another organizer cannot schedule a match -> 403 not_moderator', is(r, 403, 'not_moderator'), show(r));
r = await patch(`/fixtures/${final.id}/schedule`, org, { scheduledAt: inDays(11) });
check('the organizer schedules a match, like a moderator', r.status === 200, show(r));
r = await post(`/fixtures/${final.id}/result`, other, { homeScore: 2, awayScore: 0 });
check('another organizer cannot enter a result -> 403', is(r, 403, 'not_tournament_organizer'), show(r));
r = await post(`/fixtures/${final.id}/result`, org, { homeScore: 2, awayScore: 0 });
check('the organizer enters the result', r.status === 200 && r.body.status === 'finished', show(r));
r = await api('GET', `${C}${P}`);
check('the final is over: completed, with its winner', r.body.status === 'completed' && r.body.winnerTeamId === final.homeTeamId, show(r));

console.log('\n# cancel, delete, and a lost role');
const T2 = (await post('/tournaments', org, { name: `Org2 ${tag}`, ...base })).body.id;
r = await post(`/tournaments/${T2}/open`, { tok: token('player', org.id) });
check('the same person without the organizer role cannot run it -> 403', is(r, 403, 'forbidden'), show(r));
r = await post(`/tournaments/${T2}/cancel`, other);
check('another organizer cannot cancel it -> 403', is(r, 403, 'not_tournament_organizer'), show(r));
r = await api('DELETE', `${C}/tournaments/${T2}`, other.tok);
check('another organizer cannot delete it -> 403', is(r, 403, 'not_tournament_organizer'), show(r));
r = await api('DELETE', `${C}/tournaments/${T2}`, org.tok);
check('the organizer deletes their draft', r.status === 204, show(r));
const T3 = (await post('/tournaments', org, { name: `Org3 ${tag}`, ...base })).body.id;
r = await post(`/tournaments/${T3}/cancel`, org);
check('the organizer cancels their tournament', r.status === 200 && r.body.status === 'cancelled', show(r));

finish();
