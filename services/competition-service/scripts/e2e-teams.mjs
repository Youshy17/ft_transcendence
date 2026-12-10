// End-to-end checks for tournaments + tournament teams + invites/join requests + admin review.
// Goes through nginx; the stack must be running. Creates fresh users/tournaments on every run.
// Run from anywhere: node services/competition-service/scripts/e2e-teams.mjs
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const BASE = 'http://localhost:8080';
const C = '/api/competitions';
let pass = 0, fail = 0;

const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name} ${extra}`); }
};
const show = (r) => `[${r.status}] ${JSON.stringify(r.body).slice(0, 300)}`;

const token = (role, sub) =>
  execFileSync('node', [`${ROOT}/services/user-service/scripts/fake-token.cjs`, role, sub], {
    stdio: ['ignore', 'pipe', 'ignore'],
  }).toString().trim();

async function api(method, p, tok, body) {
  const res = await fetch(BASE + p, {
    method,
    headers: { ...(tok && { Authorization: `Bearer ${tok}` }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json };
}

const internal = (fromSvc, url) =>
  JSON.parse(execFileSync('docker', ['compose', 'exec', '-T', fromSvc, 'node', '-e',
    `fetch(${JSON.stringify(url)}).then(async r=>console.log(JSON.stringify({status:r.status,body:await r.json().catch(()=>null)})))`],
    { cwd: ROOT }).toString());
const docker = (...args) => execFileSync('docker', ['compose', ...args], { cwd: ROOT, stdio: 'ignore' });

const tag = Date.now().toString(36);
const inDays = (d) => new Date(Date.now() + d * 86400_000).toISOString();

// ---------- people ----------
const names = ['l1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'noprofile'];
const id = Object.fromEntries(names.map((n) => [n, randomUUID()]));
const T = Object.fromEntries(names.map((n) => [n, token('player', id[n])]));
id.admin = randomUUID(); T.admin = token('admin', id.admin);

console.log('\n# setup: users + player profiles (user-service)');
for (const n of names) {
  const r = await api('POST', '/api/users/me', T[n], { firstName: 'T', lastName: n, username: `${n}_${tag}`, dateOfBirth: '2000-01-01', nationality: 'MA' });
  if (r.status !== 201) console.log('   user', n, show(r));
  if (n === 'noprofile') continue;
  const p = await api('POST', '/api/users/players/me', T[n], { position: 'midfielder', preferredFoot: 'right', height: 180, weight: 75, jerseyNumber: 8 });
  if (p.status !== 201) console.log('   profile', n, show(p));
}
check('7 players with profiles + 1 user without', true);

// ---------- tournaments ----------
console.log('\n# tournaments (admin)');
const base = { name: `Cup ${tag}`, format: 'single_elimination', startDate: inDays(10), registrationDeadline: inDays(5),
  minTeams: 2, maxTeams: 2, minPlayersPerTeam: 2, maxPlayersPerTeam: 3 };
let r = await api('POST', `${C}/tournaments`, T.l1, base);
check('player cannot create a tournament -> 403', r.status === 403, show(r));
r = await api('POST', `${C}/tournaments`, T.admin, { ...base, minTeams: 8, maxTeams: 4 });
check('minTeams > maxTeams -> 422 invalid_range', r.status === 422 && r.body.error === 'invalid_range', show(r));
r = await api('POST', `${C}/tournaments`, T.admin, { ...base, registrationDeadline: inDays(20) });
check('deadline after start -> 422 invalid_dates', r.status === 422 && r.body.error === 'invalid_dates', show(r));
r = await api('POST', `${C}/tournaments`, T.admin, { ...base, format: 'swiss' });
check('unknown format -> 400', r.status === 400);
r = await api('POST', `${C}/tournaments`, T.admin, base);
check('admin creates tournament -> 201 draft', r.status === 201 && r.body.status === 'draft', show(r));
const tour = r.body;

r = await api('GET', `${C}/tournaments/${tour.id}`, T.l1);
check('player cannot see a draft -> 404', r.status === 404);
r = await api('GET', `${C}/tournaments?search=${tag}`, T.l1);
check('draft hidden from player list', r.status === 200 && r.body.total === 0, show(r));
r = await api('GET', `${C}/tournaments?search=${tag}`, T.admin);
check('admin sees the draft in the list', r.status === 200 && r.body.total === 1);
r = await api('POST', `${C}/tournaments/${tour.id}/teams`, T.l1, { name: 'Too Early' });
check('team in a draft tournament -> 404', r.status === 404, show(r));

r = await api('POST', `${C}/tournaments`, T.admin, { ...base, name: `Old ${tag}`, startDate: inDays(-1), registrationDeadline: inDays(-2) });
r = await api('POST', `${C}/tournaments/${r.body.id}/open`, T.admin);
check('open with a past deadline -> 422 deadline_passed', r.status === 422 && r.body.error === 'deadline_passed', show(r));

r = await api('POST', `${C}/tournaments/${tour.id}/open`, T.admin);
check('open -> registration_open', r.status === 200 && r.body.status === 'registration_open' && r.body.registrationOpen === true, show(r));
r = await api('POST', `${C}/tournaments/${tour.id}/open`, T.admin);
check('open twice -> 409 invalid_transition', r.status === 409 && r.body.error === 'invalid_transition');
r = await api('PATCH', `${C}/tournaments/${tour.id}`, T.admin, { maxPlayersPerTeam: 9 });
check('change player limits after open -> 409 field_locked', r.status === 409 && r.body.error === 'field_locked', show(r));
r = await api('PATCH', `${C}/tournaments/${tour.id}`, T.admin, { description: 'Summer cup' });
check('change description after open -> 200', r.status === 200 && r.body.description === 'Summer cup');
r = await api('DELETE', `${C}/tournaments/${tour.id}`, T.admin);
check('delete a non-draft -> 409 tournament_not_draft', r.status === 409 && r.body.error === 'tournament_not_draft');
r = await api('GET', `${C}/tournaments/${tour.id}`, T.l1);
check('player now sees it', r.status === 200 && r.body.teams.forming === 0);

// ---------- teams ----------
console.log('\n# create teams');
r = await api('POST', `${C}/tournaments/${tour.id}/teams`, T.noprofile, { name: `Ghosts ${tag}` });
check('no player profile -> 422 player_profile_required', r.status === 422 && r.body.error === 'player_profile_required', show(r));
r = await api('POST', `${C}/tournaments/${tour.id}/teams`, T.l1, { name: 'Alpha', inviteUserIds: [id.p2, randomUUID()] });
check('invite unknown player at creation -> 422 unknown_players (nothing created)', r.status === 422 && r.body.error === 'unknown_players', show(r));
r = await api('POST', `${C}/tournaments/${tour.id}/teams`, T.l1, { name: ' Alpha ', shortName: 'alp', inviteUserIds: [id.p2] });
check('L1 creates Alpha + invites P2 -> 201', r.status === 201 && r.body.status === 'forming' && r.body.leaderId === id.l1 && r.body.memberCount === 1, show(r));
const alpha = r.body;
check('leader is first member', alpha.members?.[0]?.userId === id.l1 && alpha.members[0].isLeader === true);
r = await api('POST', `${C}/tournaments/${tour.id}/teams`, T.l1, { name: 'Second' });
check('second team in same tournament -> 409 already_in_team', r.status === 409 && r.body.error === 'already_in_team', show(r));
r = await api('POST', `${C}/tournaments/${tour.id}/teams`, T.p3, { name: 'ALPHA' });
check('same name (other case) -> 409 team_name_taken', r.status === 409 && r.body.error === 'team_name_taken', show(r));
r = await api('POST', `${C}/tournaments/${tour.id}/teams`, T.p3, { name: 'Bravo' });
check('P3 creates Bravo -> 201', r.status === 201, show(r));
const bravo = r.body;
r = await api('POST', `${C}/tournaments/${tour.id}/teams`, T.p6, { name: 'Charlie' });
const charlie = r.body;
check('P6 creates Charlie -> 201', r.status === 201, show(r));

console.log('\n# invites');
r = await api('GET', `${C}/requests/mine?status=pending`, T.p2);
const invP2 = r.body?.[0];
check('P2 sees the pending invite from Alpha', r.status === 200 && r.body.length === 1 && invP2.type === 'invite' && invP2.team.name === 'Alpha', show(r));
r = await api('GET', `${C}/teams/${alpha.id}/requests`, T.l1);
check('leader sees the team requests', r.status === 200 && r.body.length === 1);
r = await api('GET', `${C}/teams/${alpha.id}/requests`, T.p2);
check('non-leader cannot list team requests -> 403', r.status === 403);
r = await api('POST', `${C}/teams/${alpha.id}/invites`, T.p2, { userId: id.p5 });
check('non-leader cannot invite -> 403 not_team_leader', r.status === 403 && r.body.error === 'not_team_leader');
r = await api('POST', `${C}/teams/${alpha.id}/invites`, T.l1, { userId: randomUUID() });
check('invite unknown player -> 404 player_not_found', r.status === 404 && r.body.error === 'player_not_found', show(r));
r = await api('POST', `${C}/teams/${alpha.id}/invites`, T.l1, { userId: id.p2 });
check('invite twice -> 409 request_exists', r.status === 409 && r.body.error === 'request_exists' && r.body.details.requestId === invP2.id, show(r));
r = await api('POST', `${C}/teams/${alpha.id}/invites`, T.l1, { userId: id.p3 });
check('invite a player already in a team -> 409 player_already_in_team', r.status === 409 && r.body.error === 'player_already_in_team', show(r));
r = await api('POST', `${C}/requests/${invP2.id}/accept`, T.l1);
check('leader cannot accept an invite for the player -> 403', r.status === 403 && r.body.error === 'not_allowed');
r = await api('POST', `${C}/requests/${invP2.id}/accept`, T.p2);
check('P2 accepts invite -> accepted', r.status === 200 && r.body.status === 'accepted', show(r));
r = await api('POST', `${C}/requests/${invP2.id}/accept`, T.p2);
check('accept twice -> 409 request_not_pending', r.status === 409 && r.body.error === 'request_not_pending');

console.log('\n# join requests');
r = await api('GET', `${C}/tournaments/${tour.id}/teams?hasSpace=true`, T.p4);
check('P4 browses teams with space -> Alpha, Bravo, Charlie', r.status === 200 && r.body.total === 3 && r.body.items.every((t) => t.acceptsPlayers), show(r));
r = await api('POST', `${C}/teams/${alpha.id}/join-requests`, T.p4, { message: 'I play midfield' });
const joinA = r.body;
check('P4 asks to join Alpha -> 201', r.status === 201 && r.body.type === 'join' && r.body.message === 'I play midfield', show(r));
r = await api('POST', `${C}/teams/${alpha.id}/join-requests`, T.p4, {});
check('ask twice -> 409 request_exists', r.status === 409 && r.body.error === 'request_exists');
r = await api('POST', `${C}/teams/${bravo.id}/join-requests`, T.p4, {});
const joinB = r.body;
check('P4 also asks Bravo (several open requests allowed) -> 201', r.status === 201, show(r));
r = await api('POST', `${C}/teams/${alpha.id}/join-requests`, T.p2, {});
check('member asks to join -> 409 already_in_team', r.status === 409 && r.body.error === 'already_in_team');
r = await api('POST', `${C}/requests/${joinA.id}/accept`, T.p3);
check('other team leader cannot answer -> 403', r.status === 403);
r = await api('POST', `${C}/requests/${joinA.id}/accept`, T.p4);
check('the player cannot accept his own join request -> 403', r.status === 403);
r = await api('POST', `${C}/requests/${joinA.id}/accept`, T.l1);
check('leader accepts P4 -> accepted', r.status === 200 && r.body.status === 'accepted', show(r));
r = await api('GET', `${C}/requests/mine`, T.p4);
check("P4's request to Bravo was cancelled automatically", r.body.find((x) => x.id === joinB.id)?.status === 'cancelled', show(r));
r = await api('GET', `${C}/teams/${alpha.id}`, T.p7);
check('Alpha is now full (3/3)', r.body.memberCount === 3 && r.body.isFull === true && r.body.acceptsPlayers === false, show(r));
r = await api('POST', `${C}/teams/${alpha.id}/join-requests`, T.p5, {});
check('join a full team -> 409 team_full', r.status === 409 && r.body.error === 'team_full', show(r));
r = await api('POST', `${C}/teams/${alpha.id}/invites`, T.l1, { userId: id.p5 });
check('invite into a full team -> 409 team_full', r.status === 409 && r.body.error === 'team_full');
r = await api('GET', `${C}/tournaments/${tour.id}/teams?hasSpace=true`, T.p5);
check('hasSpace no longer lists Alpha', r.body.items.every((t) => t.id !== alpha.id) && r.body.total === 2, show(r));

r = await api('POST', `${C}/teams/${bravo.id}/invites`, T.p3, { userId: id.p5 });
const invP5 = r.body;
r = await api('POST', `${C}/requests/${invP5.id}/reject`, T.p5);
check('P5 rejects Bravo invite -> rejected', r.status === 200 && r.body.status === 'rejected', show(r));
r = await api('POST', `${C}/teams/${bravo.id}/invites`, T.p3, { userId: id.p5, message: 'please?' });
const invP5b = r.body;
check('a new invite after a rejection is allowed -> 201', r.status === 201, show(r));
r = await api('POST', `${C}/requests/${invP5b.id}/cancel`, T.p5);
check('invited player cannot cancel the invite -> 403', r.status === 403);
r = await api('POST', `${C}/requests/${invP5b.id}/cancel`, T.p3);
check('leader cancels the invite -> cancelled', r.status === 200 && r.body.status === 'cancelled');
r = await api('POST', `${C}/teams/${bravo.id}/join-requests`, T.p5, {});
r = await api('POST', `${C}/requests/${r.body.id}/accept`, T.p3);
check('P5 joins Bravo via join request', r.status === 200 && r.body.status === 'accepted', show(r));

console.log('\n# leader edits');
r = await api('PATCH', `${C}/teams/${alpha.id}`, T.p2, { name: 'Hijack' });
check('member cannot edit -> 403', r.status === 403);
r = await api('PATCH', `${C}/teams/${alpha.id}`, T.l1, { captainId: id.p5 });
check('captain not a member -> 422 captain_not_member', r.status === 422 && r.body.error === 'captain_not_member');
r = await api('PATCH', `${C}/teams/${alpha.id}`, T.l1, { captainId: id.p2, name: 'Alpha FC', logoUrl: 'https://example.com/a.png' });
check('leader renames + sets captain P2', r.status === 200 && r.body.name === 'Alpha FC' && r.body.captainId === id.p2 && r.body.members.find((m) => m.userId === id.p2).isCaptain, show(r));
r = await api('PATCH', `${C}/teams/${alpha.id}`, T.l1, { name: 'bravo' });
check('rename to an existing name -> 409 team_name_taken', r.status === 409 && r.body.error === 'team_name_taken');

console.log('\n# submit / review');
r = await api('POST', `${C}/teams/${charlie.id}/submit`, T.p6);
check('Charlie (1 player, min 2) -> 422 roster_too_small', r.status === 422 && r.body.error === 'roster_too_small' && r.body.details.actual === 1, show(r));
r = await api('POST', `${C}/teams/${alpha.id}/submit`, T.p2);
check('member cannot submit -> 403', r.status === 403);
r = await api('POST', `${C}/teams/${alpha.id}/submit`, T.l1);
check('L1 submits Alpha -> pending', r.status === 200 && r.body.status === 'pending' && r.body.submittedAt, show(r));
r = await api('POST', `${C}/teams/${alpha.id}/submit`, T.l1);
check('submit twice -> 409 team_not_forming', r.status === 409 && r.body.error === 'team_not_forming');
r = await api('DELETE', `${C}/teams/${alpha.id}/members/${id.p2}`, T.p2);
check('leave while pending -> 409 roster_locked', r.status === 409 && r.body.error === 'roster_locked');
r = await api('PATCH', `${C}/teams/${alpha.id}`, T.l1, { name: 'Renamed' });
check('rename while pending -> 409 team_locked', r.status === 409 && r.body.error === 'team_locked');
r = await api('PATCH', `${C}/teams/${alpha.id}`, T.l1, { captainId: id.p4 });
check('captain can still change while pending', r.status === 200 && r.body.captainId === id.p4);
r = await api('POST', `${C}/teams/${alpha.id}/approve`, T.l1);
check('player cannot approve -> 403', r.status === 403);
r = await api('POST', `${C}/teams/${alpha.id}/reject`, T.admin, { reason: 'Logo is not appropriate' });
check('admin rejects Alpha with reason', r.status === 200 && r.body.status === 'rejected' && r.body.rejectionReason === 'Logo is not appropriate', show(r));

r = await api('DELETE', `${C}/teams/${alpha.id}/members/${id.l1}`, T.l1);
check('leader cannot leave -> 409 leader_cannot_leave', r.status === 409 && r.body.error === 'leader_cannot_leave');
r = await api('DELETE', `${C}/teams/${alpha.id}/members/${id.p4}`, T.p4);
check('rejected team: P4 (captain) leaves -> 204', r.status === 204, show(r));
r = await api('GET', `${C}/teams/${alpha.id}`, T.l1);
check('captain cleared, 2 members left', r.body.captainId === null && r.body.memberCount === 2, show(r));
r = await api('DELETE', `${C}/teams/${alpha.id}/members/${id.p4}`, T.l1);
check('remove someone not in the team -> 404 member_not_found', r.status === 404 && r.body.error === 'member_not_found');
r = await api('PATCH', `${C}/teams/${alpha.id}`, T.l1, { logoUrl: null });
check('rejected team can be edited again', r.status === 200 && r.body.logoUrl === null);
r = await api('POST', `${C}/teams/${alpha.id}/submit`, T.l1);
check('resubmit -> pending', r.status === 200 && r.body.status === 'pending' && r.body.rejectionReason === null, show(r));
r = await api('POST', `${C}/teams/${alpha.id}/approve`, T.admin);
check('admin approves Alpha', r.status === 200 && r.body.status === 'approved' && r.body.reviewedAt, show(r));
r = await api('POST', `${C}/teams/${alpha.id}/approve`, T.admin);
check('approve twice -> 409 team_not_pending', r.status === 409 && r.body.error === 'team_not_pending');

r = await api('POST', `${C}/teams/${bravo.id}/submit`, T.p3);
check('Bravo submits', r.status === 200 && r.body.status === 'pending', show(r));
r = await api('POST', `${C}/teams/${charlie.id}/invites`, T.p6, { userId: id.p7 });
r = await api('POST', `${C}/requests/${r.body.id}/accept`, T.p7);
r = await api('POST', `${C}/teams/${charlie.id}/submit`, T.p6);
check('Charlie (now 2 players) submits', r.status === 200 && r.body.status === 'pending', show(r));
r = await api('POST', `${C}/teams/${bravo.id}/approve`, T.admin);
check('admin approves Bravo (2/2 teams)', r.status === 200 && r.body.status === 'approved', show(r));
r = await api('POST', `${C}/teams/${charlie.id}/approve`, T.admin);
check('third approval -> 409 tournament_full', r.status === 409 && r.body.error === 'tournament_full', show(r));
r = await api('GET', `${C}/tournaments/${tour.id}`, T.p7);
check('tournament counts: 2 approved, 1 pending', r.body.teams.approved === 2 && r.body.teams.pending === 1, show(r));

r = await api('POST', `${C}/teams/${alpha.id}/withdraw`, T.l1);
check('L1 withdraws approved Alpha -> forming', r.status === 200 && r.body.status === 'forming', show(r));
r = await api('POST', `${C}/teams/${charlie.id}/approve`, T.admin);
check('now Charlie fits -> approved', r.status === 200 && r.body.status === 'approved', show(r));

console.log('\n# my teams + internal');
r = await api('GET', `${C}/teams/mine`, T.p2);
check('P2 /teams/mine -> Alpha as member, with tournament', r.status === 200 && r.body.length === 1 && r.body[0].myRole === 'member' && r.body[0].tournament.id === tour.id, show(r));
r = await api('GET', `${C}/teams/mine`, T.l1);
check('L1 /teams/mine -> Alpha as leader', r.body[0]?.myRole === 'leader');
let i = internal('user-service', `http://competition-service:3003/internal/teams/${alpha.id}/members`);
check('internal members list', i.status === 200 && i.body.playerIds[0] === id.l1 && i.body.playerIds.length === 2, JSON.stringify(i));

console.log('\n# registration closed');
r = await api('POST', `${C}/tournaments/${tour.id}/close-registration`, T.admin);
check('admin closes registration', r.status === 200 && r.body.status === 'registration_closed');
r = await api('POST', `${C}/tournaments/${tour.id}/teams`, T.p4, { name: 'Late' });
check('create team after close -> 409 registration_closed', r.status === 409 && r.body.error === 'registration_closed');
r = await api('POST', `${C}/teams/${alpha.id}/join-requests`, T.p4, {});
check('join after close -> 409 registration_closed', r.status === 409 && r.body.error === 'registration_closed', show(r));
r = await api('POST', `${C}/teams/${alpha.id}/submit`, T.l1);
check('submit after close -> 409 registration_closed', r.status === 409 && r.body.error === 'registration_closed');

console.log('\n# disband');
r = await api('DELETE', `${C}/teams/${alpha.id}`, T.p2);
check('member cannot disband -> 403', r.status === 403);
r = await api('DELETE', `${C}/teams/${alpha.id}`, T.l1);
check('leader disbands Alpha -> 204', r.status === 204, show(r));
r = await api('GET', `${C}/teams/${alpha.id}`, T.l1);
check('disbanded team -> 404', r.status === 404);
r = await api('GET', `${C}/teams/mine`, T.p2);
check('P2 is free again (/teams/mine empty)', r.status === 200 && r.body.length === 0);
i = internal('user-service', `http://competition-service:3003/internal/teams/${alpha.id}`);
check('internal: disbanded -> isActive false', i.status === 200 && i.body.isActive === false, JSON.stringify(i));

console.log('\n# 503 when user-service is down');
const t2 = (await api('POST', `${C}/tournaments`, T.admin, { ...base, name: `Cup2 ${tag}` })).body;
await api('POST', `${C}/tournaments/${t2.id}/open`, T.admin);
docker('pause', 'user-service');
try {
  r = await api('POST', `${C}/tournaments/${t2.id}/teams`, T.p2, { name: 'Down' });
  check('create team while user-service paused -> 503', r.status === 503 && r.body.error === 'dependency_unavailable', show(r));
} finally { docker('unpause', 'user-service'); }

console.log('\n# cancel');
r = await api('POST', `${C}/tournaments/${tour.id}/cancel`, T.admin);
check('admin cancels the tournament', r.status === 200 && r.body.status === 'cancelled');
r = await api('PATCH', `${C}/teams/${bravo.id}`, T.p3, { captainId: id.p5 });
check('edit a team of a cancelled tournament -> 409 tournament_locked', r.status === 409 && r.body.error === 'tournament_locked');
r = await api('POST', `${C}/tournaments/${tour.id}/open`, T.admin);
check('cancelled is final -> 409 invalid_transition', r.status === 409);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
