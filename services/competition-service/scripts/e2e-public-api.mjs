// Public API: keys, scopes, rate limit, the 7 routes and their documentation. Briefly pauses Redis.
// Run: node services/competition-service/scripts/e2e-public-api.mjs
import { randomUUID } from 'node:crypto';
import { api, approvedTeam, C, check, docker, finish, inDays, is, makeAdmin, makePlayers, openTournament, show, sleep, tag } from './e2e-lib.mjs';

const admin = makeAdmin();
const [p1, p2] = await makePlayers('pa', 2);
const P = `${C}/public/tournaments`;
const call = (method, path, key, body) => api(method, path, null, body, key ? { 'X-API-Key': key } : {});
let r;

console.log('\n# keys (admin)');
r = await api('POST', `${C}/api-keys`, p1.tok, { name: 'Mine', scopes: ['read'] });
check('player cannot create a key -> 403', is(r, 403, 'forbidden'));
r = await api('GET', `${C}/api-keys`);
check('guest cannot list keys -> 401', is(r, 401, 'missing_token'));
r = await api('POST', `${C}/api-keys`, admin.tok, { name: 'Bad', scopes: ['write'] });
check('write without read -> 400', is(r, 400, 'invalid_input') && r.body.details.fields.scopes, show(r));
r = await api('POST', `${C}/api-keys`, admin.tok, { name: 'Bad', scopes: ['read', 'root'] });
check('unknown scope -> 400', is(r, 400, 'invalid_input'));
r = await api('POST', `${C}/api-keys`, admin.tok, { name: `Reader ${tag}`, scopes: ['read'] });
const reader = r.body;
check('key created, shown once', r.status === 201 && reader.key.startsWith(reader.prefix) && reader.prefix.length === 8 && !('keyHash' in reader), show({ ...r, body: { ...r.body, key: '(hidden)' } }));
const writer = (await api('POST', `${C}/api-keys`, admin.tok, { name: `Writer ${tag}`, scopes: ['read', 'write'] })).body;
r = await api('GET', `${C}/api-keys`, admin.tok);
check('the list never contains keys or hashes', r.status === 200 && r.body.some((k) => k.id === reader.id) && r.body.every((k) => !('key' in k) && !('keyHash' in k)));

console.log('\n# access');
r = await call('GET', P);
check('no key -> 401 invalid_api_key', is(r, 401, 'invalid_api_key'), show(r));
r = await call('GET', P, 'ft_wrong');
check('wrong key -> 401', is(r, 401, 'invalid_api_key'));
r = await api('GET', P, admin.tok);
check('an access token is not an API key -> 401', is(r, 401, 'invalid_api_key'));
r = await call('GET', `${P}?limit=5`, reader.key);
check('read key lists tournaments, with the limit headers', r.status === 200 && r.body.limit === 5 && r.headers.get('x-ratelimit-limit') === '60' && Number(r.headers.get('x-ratelimit-remaining')) < 60, show(r));
r = await call('POST', P, reader.key, {});
check('write with a read key -> 403 insufficient_scope', is(r, 403, 'insufficient_scope'), show(r));
r = await api('GET', `${C}/api-keys`, admin.tok);
check('lastUsedAt is set', r.body.find((k) => k.id === reader.id).lastUsedAt !== null);

console.log('\n# tournaments');
const dto = { name: `Api ${tag}`, format: 'round_robin', startDate: inDays(9), registrationDeadline: inDays(5), maxTeams: 4, legs: 2 };
r = await call('POST', P, writer.key, { ...dto, legs: 3 });
check('invalid body -> 400 with the field', is(r, 400, 'invalid_input') && r.body.details.fields.legs);
r = await call('POST', P, writer.key, dto);
const t = r.body;
check('POST -> 201 draft, created as the admin of the key', r.status === 201 && t.status === 'draft' && t.createdById === admin.id && t.legs === 2 && t.halfDurationMinutes === 45, show(r));
r = await call('GET', `${P}/${t.id}`, writer.key);
check('drafts are not readable -> 404', is(r, 404, 'tournament_not_found'));
r = await call('GET', `${P}?search=${tag}`, writer.key);
check('nor listed', r.body.total === 0);
r = await call('PUT', `${P}/${t.id}`, writer.key, { name: 'Half' });
check('PUT needs the full body -> 400', is(r, 400, 'invalid_input'));
r = await call('PUT', `${P}/${t.id}`, writer.key, { ...dto, halfDurationMinutes: 30 });
check('PUT sets halfDurationMinutes', r.status === 200 && r.body.halfDurationMinutes === 30, show(r));
r = await call('PUT', `${P}/${t.id}`, writer.key, { ...dto, name: `Api2 ${tag}`, legs: undefined });
check('PUT replaces; a field left out goes back to its default', r.status === 200 && r.body.name === `Api2 ${tag}` && r.body.legs === 1 && r.body.halfDurationMinutes === 45, show(r));
r = await call('PUT', `${P}/${randomUUID()}`, writer.key, dto);
check('PUT unknown -> 404', is(r, 404, 'tournament_not_found'));
r = await call('DELETE', `${P}/${t.id}`, reader.key);
check('DELETE with a read key -> 403', is(r, 403, 'insufficient_scope'));
r = await call('DELETE', `${P}/${t.id}`, writer.key);
check('DELETE a draft -> 204', r.status === 204);

const lg = await openTournament(admin, { name: `Pub ${tag}`, format: 'round_robin' });
await approvedTeam(admin, lg.id, p1, 'Public One');
await api('POST', `${C}/tournaments/${lg.id}/teams`, p2.tok, { name: 'Still Forming' });
r = await call('PUT', `${P}/${lg.id}`, writer.key, dto);
check('PUT on an open tournament -> 409 tournament_not_draft', is(r, 409, 'tournament_not_draft'));
r = await call('DELETE', `${P}/${lg.id}`, writer.key);
check('DELETE on an open tournament -> 409', is(r, 409, 'tournament_not_draft'));
r = await call('GET', `${P}/${lg.id}`, reader.key);
check('GET one', r.status === 200 && r.body.teams.approved === 1);
r = await call('GET', `${P}/${lg.id}/teams`, reader.key);
check('only approved teams, with member counts', r.status === 200 && r.body.total === 1 && r.body.items[0].name === 'Public One' && r.body.items[0].memberCount === 1 && !('rejectionReason' in r.body.items[0]), show(r));
r = await call('GET', `${P}/${lg.id}/standings`, reader.key);
check('standings', r.status === 200 && r.body[0].teamName === 'Public One', show(r));

console.log('\n# documentation');
r = await api('GET', `${C}/public/docs`);
check('the page opens without a key', r.status === 200 && String(r.body).includes('swagger-ui'));
r = await api('GET', `${C}/public/docs/swagger-ui-bundle.js`);
check('its script loads through nginx', r.status === 200 && String(r.body).length > 100000);
r = await api('GET', `${C}/public/docs-json`);
const doc = r.body;
const ops = Object.entries(doc.paths ?? {}).flatMap(([p, o]) => Object.keys(o).map((m) => `${m} ${p}`));
check('documents exactly the 7 public routes', ops.length === 7 && ops.every((o) => o.includes('/api/competitions/public/')), ops.join(', '));
check('uses GET, POST, PUT and DELETE', ['get', 'post', 'put', 'delete'].every((m) => ops.some((o) => o.startsWith(`${m} `))));
check('describes the key header', doc.components.securitySchemes['api-key'].name === 'X-API-Key');
const schema = doc.components.schemas;
check('describes the body: required fields and limits', schema.CreateTournamentDto.required.sort().join() === 'format,name,registrationDeadline,startDate' && schema.CreateTournamentDto.properties.maxTeams.maximum === 64, JSON.stringify(schema.CreateTournamentDto));
const half = schema.CreateTournamentDto.properties.halfDurationMinutes;
check('describes halfDurationMinutes: optional, 1 to 45, in the answer too', half?.minimum === 1 && half?.maximum === 45 && !schema.CreateTournamentDto.required.includes('halfDurationMinutes') && schema.TournamentDto.properties.halfDurationMinutes, JSON.stringify(half));
check('describes the answer', schema.TournamentDto.properties.teams && schema.StandingRowDto && schema.ErrorDto, Object.keys(schema).join());
check('nothing internal in the schemas', !Object.keys(schema).some((s) => /ApiKey|Invite|Moderator/.test(s)), Object.keys(schema).join());

console.log('\n# rate limit');
const left = 60 - (Date.now() / 1000) % 60;
if (left < 8) await sleep((left + 1) * 1000); // stay inside one minute
const burst = (await api('POST', `${C}/api-keys`, admin.tok, { name: `Burst ${tag}`, scopes: ['read'] })).body;
const rs = await Promise.all(Array.from({ length: 65 }, () => call('GET', `${P}?limit=1`, burst.key)));
const ok = rs.filter((x) => x.status === 200), over = rs.filter((x) => x.status === 429);
check('65 requests at once -> 60 pass, 5 are refused', ok.length === 60 && over.length === 5, `${ok.length} / ${over.length}`);
const wait = Number(over[0]?.headers.get('retry-after'));
check('429 rate_limited with Retry-After', over[0]?.body.error === 'rate_limited' && wait > 0 && wait <= 60, over[0] && show(over[0]));
r = await call('GET', `${P}?limit=1`, reader.key);
check('another key is not affected', r.status === 200);
r = await api('GET', `${C}/tournaments?limit=1`);
check('the normal API is not limited', r.status === 200);

console.log('\n# Redis away');
docker('pause', 'redis');
try {
  r = await call('GET', `${P}?limit=1`, reader.key);
  check('public API -> 503 dependency_unavailable', is(r, 503, 'dependency_unavailable'), show(r));
  r = await api('GET', `${C}/tournaments?limit=1`);
  check('the normal API still works', r.status === 200);
} finally { docker('unpause', 'redis'); }
await sleep(1500);
r = await call('GET', `${P}?limit=1`, reader.key);
check('back after Redis returns', r.status === 200, show(r));

console.log('\n# revoke');
r = await api('DELETE', `${C}/api-keys/${reader.id}`, admin.tok);
check('revoke -> 204', r.status === 204);
r = await call('GET', P, reader.key);
check('a revoked key -> 401', is(r, 401, 'invalid_api_key'));
r = await api('DELETE', `${C}/api-keys/${reader.id}`, admin.tok);
check('revoke twice -> 404 api_key_not_found', is(r, 404, 'api_key_not_found'));
for (const k of [writer, burst]) await api('DELETE', `${C}/api-keys/${k.id}`, admin.tok);

finish();
