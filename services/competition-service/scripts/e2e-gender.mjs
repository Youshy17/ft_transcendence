// Men's, women's and mixed tournaments: who may create a team, be invited, or ask to join.
// Run: node services/competition-service/scripts/e2e-gender.mjs
import { execFileSync } from 'node:child_process';
import { api, C, check, finish, inDays, is, makeAdmin, makePlayer, openTournament, ROOT, show, tag } from './e2e-lib.mjs';

/** makes it a player profile from before the gender existed: gender null */
const forgetGender = (userId) => execFileSync('docker', ['compose', 'exec', '-T', 'postgres', 'sh', '-c',
  'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -qtA -c "$0"', `UPDATE users.player_profiles SET gender = NULL WHERE user_id = '${userId}'`],
  { cwd: ROOT, stdio: 'ignore' });

const admin = makeAdmin();
const [m1, m2, m3] = [await makePlayer('gm1'), await makePlayer('gm2'), await makePlayer('gm3')];
const [f1, f2, f3] = [
  await makePlayer('gf1', { gender: 'female' }), await makePlayer('gf2', { gender: 'female' }), await makePlayer('gf3', { gender: 'female' }),
];
const old = await makePlayer('gold');
forgetGender(old.id);

const team = (t, leader, body = {}) => api('POST', `${C}/tournaments/${t.id}/teams`, leader.tok, { name: `G ${leader.id.slice(0, 8)}`, ...body });
const invite = (teamId, leader, player) => api('POST', `${C}/teams/${teamId}/invites`, leader.tok, { userId: player.id });
const join = (teamId, player) => api('POST', `${C}/teams/${teamId}/join-requests`, player.tok, {});
const MEN_ONLY = "This is a men's tournament: only male players can join.";
const WOMEN_ONLY = "This is a women's tournament: only female players can join.";
let r;

console.log('\n# the tournament says who may play');
const base = { name: `Gender ${tag}`, format: 'single_elimination', startDate: inDays(10), registrationDeadline: inDays(5) };
r = await api('POST', `${C}/tournaments`, admin.tok, base);
check('it is required -> 400', is(r, 400, 'invalid_input') && r.body.details?.fields?.gender, show(r));
r = await api('POST', `${C}/tournaments`, admin.tok, { ...base, gender: 'both' });
check('men, women or mixed -> 400', is(r, 400, 'invalid_input') && r.body.details?.fields?.gender, show(r));
r = await api('POST', `${C}/tournaments`, admin.tok, { ...base, gender: 'men' });
check('created with it', r.status === 201 && r.body.gender === 'men', show(r));
const draft = r.body;
r = await api('PATCH', `${C}/tournaments/${draft.id}`, admin.tok, { gender: 'women' });
check('a draft can change it', r.status === 200 && r.body.gender === 'women', show(r));
r = await api('PATCH', `${C}/tournaments/${draft.id}`, admin.tok, { gender: null });
check('not to null -> 400', is(r, 400, 'invalid_input'), show(r));
await api('POST', `${C}/tournaments/${draft.id}/open`, admin.tok);
r = await api('PATCH', `${C}/tournaments/${draft.id}`, admin.tok, { gender: 'mixed' });
check('locked once registration is open -> 409 field_locked', is(r, 409, 'field_locked') && r.body.details?.fields?.includes('gender'), show(r));

const men = await openTournament(admin, { name: `Men ${tag}`, gender: 'men' });
const women = await openTournament(admin, { name: `Women ${tag}`, gender: 'women' });
const mixed = await openTournament(admin, { name: `Mixed ${tag}`, gender: 'mixed' });

console.log('\n# GET /tournaments?gender');
const named = async (gender) => {
  const res = await api('GET', `${C}/tournaments?gender=${gender}&search=${tag}&sort=name`, admin.tok);
  return res.body.items?.map((t) => t.name.replace(` ${tag}`, '')).join() ?? show(res);
};
check('women', (await named('women')) === 'Gender,Women', await named('women'));
check('men', (await named('men')) === 'Men', await named('men'));
check('mixed', (await named('mixed')) === 'Mixed', await named('mixed'));
r = await api('GET', `${C}/tournaments?gender=female`, admin.tok);
check('another value -> 400', is(r, 400, 'invalid_input'), show(r));

console.log("\n# a men's tournament: male players only");
r = await team(men, f1);
check('a female player cannot create a team -> 422 gender_not_allowed', is(r, 422, 'gender_not_allowed')
  && r.body.message === MEN_ONLY && r.body.details?.userId === f1.id && r.body.details?.tournamentGender === 'men', show(r));
r = await team(men, m2, { inviteUserIds: [m3.id, f2.id] });
check('nor be invited with a new team -> 422, naming her', is(r, 422, 'gender_not_allowed') && r.body.details?.userId === f2.id, show(r));
r = await team(men, m1);
check('a male player can', r.status === 201, show(r));
const menTeam = r.body;
r = await api('GET', `${C}/tournaments/${men.id}/teams`, admin.tok);
check('the refused team was not made', r.body.total === 1, show(r));
r = await invite(menTeam.id, m1, f1);
check('the leader cannot invite a female player -> 422', is(r, 422, 'gender_not_allowed') && r.body.details?.userId === f1.id, show(r));
r = await invite(menTeam.id, m1, m2);
check('a male one, yes', r.status === 201, show(r));
r = await join(menTeam.id, f2);
check('a female player cannot ask to join -> 422', is(r, 422, 'gender_not_allowed') && r.body.message === MEN_ONLY, show(r));
r = await join(menTeam.id, m3);
check('a male one can', r.status === 201, show(r));

console.log("\n# a women's tournament: female players only");
r = await team(women, m1);
check('a male player cannot create a team -> 422', is(r, 422, 'gender_not_allowed') && r.body.message === WOMEN_ONLY, show(r));
r = await team(women, f1, { inviteUserIds: [f2.id] });
check('a female player can, and invite female players with it', r.status === 201, show(r));
const womenTeam = r.body;
r = await invite(womenTeam.id, f1, m2);
check('a male player cannot be invited -> 422', is(r, 422, 'gender_not_allowed'), show(r));
r = await join(womenTeam.id, m3);
check('nor ask to join -> 422', is(r, 422, 'gender_not_allowed'), show(r));
r = await join(womenTeam.id, f3);
check('a female player can ask', r.status === 201, show(r));

console.log('\n# a player profile from before the gender existed (gender null)');
r = await team(men, old);
check("no team in a men's tournament -> 422 gender_required, saying where to set it", is(r, 422, 'gender_required')
  && r.body.message.startsWith(MEN_ONLY) && r.body.message.includes('PATCH /api/users/players/me'), show(r));
r = await invite(womenTeam.id, f1, old);
check("no invite to a women's team; the leader is told why", is(r, 422, 'gender_required')
  && r.body.message === `${WOMEN_ONLY} This player has not set their gender yet.`, show(r));
r = await join(menTeam.id, old);
check('no request to join either', is(r, 422, 'gender_required'), show(r));

console.log('\n# a mixed tournament: everyone');
r = await team(mixed, m1, { inviteUserIds: [f1.id, old.id] });
check('a male leader invites a female player and one with no gender yet', r.status === 201, show(r));
const mixedTeam = r.body;
r = await join(mixedTeam.id, f2);
check('a female player asks to join', r.status === 201, show(r));
r = await team(mixed, f3);
check('a female player creates a team', r.status === 201, show(r));
const mine = await api('GET', `${C}/requests/mine?status=pending`, old.tok);
const invited = mine.body.find?.((q) => q.teamId === mixedTeam.id);
r = await api('POST', `${C}/requests/${invited?.id}/accept`, old.tok);
check('the player with no gender accepts the invite', r.status === 200 && r.body.status === 'accepted', show(r));

console.log('\n# once that player sets it');
r = await api('PATCH', '/api/users/players/me', old.tok, { gender: 'male' });
check('they set it (once)', r.status === 200 && r.body.gender === 'male', show(r));
r = await join(menTeam.id, old);
check("now they may ask to join a men's team", r.status === 201, show(r));
r = await join(womenTeam.id, old);
check("and still not a women's one", is(r, 422, 'gender_not_allowed'), show(r));

finish();
