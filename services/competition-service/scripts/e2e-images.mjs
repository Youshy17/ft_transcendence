// Uploaded pictures: team logos and tournament covers, and the public route that serves them.
// Run: node services/competition-service/scripts/e2e-images.mjs
import { randomUUID } from 'node:crypto';
import { api, BASE, C, check, finish, inDays, is, makeAdmin, makePlayers, openTournament, show, tag, token } from './e2e-lib.mjs';

const admin = makeAdmin();
const organizer = (() => { const id = randomUUID(); return { id, tok: token('player,organizer', id) }; })();
const [lead, other] = await makePlayers('img', 2);
let r;

// a real 1x1 PNG, and files that only need the right first bytes
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg==', 'base64');
const JPEG = Buffer.concat([Buffer.from('ffd8ffe000104a464946', 'hex'), Buffer.alloc(64, 1)]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const sized = (bytes) => Buffer.concat([PNG, Buffer.alloc(bytes - PNG.length)]);

/** a multipart upload, the way a browser sends a file input */
async function upload(path, tok, data, { field = 'file', type = 'image/png' } = {}) {
  const form = new FormData();
  form.append(field, new Blob([data], { type }), 'picture');
  const res = await fetch(BASE + path, { method: 'PUT', headers: tok ? { Authorization: `Bearer ${tok}` } : {}, body: form });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}

/** the picture as an <img> tag gets it: no token */
async function picture(url) {
  const res = await fetch(BASE + url);
  return { status: res.status, type: res.headers.get('content-type'), cache: res.headers.get('cache-control'),
    sniff: res.headers.get('x-content-type-options'), data: Buffer.from(await res.arrayBuffer()) };
}

const IMAGE_URL = /^\/api\/competitions\/images\/[0-9a-f-]{36}$/;

console.log('\n# team logo');
const tour = await openTournament(admin, { name: `Pictures ${tag}` });
const team = (await api('POST', `${C}/tournaments/${tour.id}/teams`, lead.tok, { name: `Logo ${tag}` })).body;
const logo = `${C}/teams/${team.id}/logo`;

r = await upload(logo, lead.tok, PNG);
check('leader uploads a PNG -> 200 with our address', r.status === 200 && IMAGE_URL.test(r.body.logoUrl), show(r));
const first = r.body.logoUrl;
let p = await picture(first);
check('the picture is public, with its type and the same bytes', p.status === 200 && p.type === 'image/png' && p.data.equals(PNG), `${p.status} ${p.type}`);
check('the browser may keep it, and must not guess its type', /immutable/.test(p.cache ?? '') && p.sniff === 'nosniff', `${p.cache} ${p.sniff}`);

r = await upload(logo, lead.tok, JPEG, { type: 'image/jpeg' });
check('a new logo -> a new address', r.status === 200 && IMAGE_URL.test(r.body.logoUrl) && r.body.logoUrl !== first, show(r));
const second = r.body.logoUrl;
p = await picture(first);
check('the old picture is deleted -> 404', p.status === 404, String(p.status));
p = await picture(second);
check('the new one is a JPEG', p.status === 200 && p.type === 'image/jpeg', `${p.status} ${p.type}`);
r = await api('GET', `${C}/teams/${team.id}`, lead.tok);
check('the team shows the new logo', r.body.logoUrl === second, show(r));

console.log('\n# refused uploads');
r = await upload(logo, lead.tok, SVG, { type: 'image/png' });
check('SVG, even sent as image/png -> 415', is(r, 415, 'image_type_not_allowed'), show(r));
r = await upload(logo, lead.tok, sized(2 * 1024 * 1024 + 1));
check('logo over 2 MB -> 413', is(r, 413, 'image_too_large') && r.body.details?.maxBytes === 2 * 1024 * 1024, show(r));
r = await upload(logo, lead.tok, PNG, { field: 'logo' });
check('wrong field name -> 400 image_missing', is(r, 400, 'image_missing'), show(r));
r = await api('PUT', logo, lead.tok, { file: 'x' });
check('JSON instead of a form -> 400 image_missing', is(r, 400, 'image_missing'), show(r));
r = await upload(`${C}/teams/x/logo`, lead.tok, PNG);
check('bad team id -> 400', is(r, 400, 'invalid_input'), show(r));
r = await upload(`${C}/teams/${randomUUID()}/logo`, lead.tok, PNG);
check('unknown team -> 404', r.status === 404, show(r));
r = await upload(logo, other.tok, PNG);
check('not the leader -> 403', r.status === 403, show(r));
r = await upload(logo, null, PNG);
check('no token -> 401', r.status === 401, show(r));
r = await api('GET', `${C}/teams/${team.id}`, lead.tok);
check('refused uploads changed nothing', r.body.logoUrl === second, show(r));
p = await picture(`${C}/images/${randomUUID()}`);
check('unknown picture -> 404', p.status === 404, String(p.status));
p = await picture(`${C}/images/x`);
check('bad picture id -> 400', p.status === 400, String(p.status));

console.log('\n# typed links and locked teams');
r = await api('PATCH', `${C}/teams/${team.id}`, lead.tok, { logoUrl: 'https://example.com/logo.png' });
check('a typed link still works -> 200', r.status === 200 && r.body.logoUrl === 'https://example.com/logo.png', show(r));
p = await picture(second);
check('it deletes the uploaded picture it replaces', p.status === 404, String(p.status));
r = await upload(logo, lead.tok, PNG);
check('upload again over a typed link -> 200', r.status === 200 && IMAGE_URL.test(r.body.logoUrl), show(r));
const third = r.body.logoUrl;
r = await api('POST', `${C}/teams/${team.id}/submit`, lead.tok);
check('team submitted', r.status === 200, show(r));
r = await upload(logo, lead.tok, PNG);
check('a submitted team -> 409 team_locked', is(r, 409, 'team_locked'), show(r));
r = await api('DELETE', logo, lead.tok);
check('removing it too -> 409 team_locked', is(r, 409, 'team_locked'), show(r));
r = await upload(logo, admin.tok, JPEG, { type: 'image/jpeg' });
check('an admin can still change it -> 200', r.status === 200 && IMAGE_URL.test(r.body.logoUrl), show(r));
const fourth = r.body.logoUrl;
r = await api('DELETE', logo, admin.tok);
check('admin removes the logo -> 204', r.status === 204, show(r));
r = await api('GET', `${C}/teams/${team.id}`, lead.tok);
p = await picture(fourth);
check('no logo, picture deleted', r.body.logoUrl === null && p.status === 404 && (await picture(third)).status === 404, show(r));
r = await api('DELETE', logo, admin.tok);
check('removing no logo -> 204', r.status === 204, show(r));

const gone = (await api('POST', `${C}/tournaments/${tour.id}/teams`, other.tok, { name: `Gone ${tag}` })).body;
r = await upload(`${C}/teams/${gone.id}/logo`, other.tok, PNG);
const goneLogo = r.body.logoUrl;
r = await api('DELETE', `${C}/teams/${gone.id}`, other.tok);
p = await picture(goneLogo);
check('disbanding a team deletes its logo', IMAGE_URL.test(goneLogo ?? '') && r.status === 204 && p.status === 404, `${show(r)} ${p.status}`);

console.log('\n# tournament cover');
const cover = `${C}/tournaments/${tour.id}/cover`;
r = await upload(cover, admin.tok, sized(3 * 1024 * 1024));
check('a 3 MB cover (over the logo limit) -> 200', r.status === 200 && IMAGE_URL.test(r.body.coverUrl), show(r));
const bigCover = r.body.coverUrl;
r = await api('GET', `${C}/tournaments/${tour.id}`);
check('the tournament shows it, guests too', r.status === 200 && r.body.coverUrl === bigCover, show(r));
r = await api('GET', `${C}/tournaments?search=Pictures%20${tag}`);
check('and so does the list', r.body.items?.[0]?.coverUrl === bigCover, show(r));
r = await upload(cover, admin.tok, sized(4 * 1024 * 1024 + 1));
check('cover over 4 MB -> 413', is(r, 413, 'image_too_large'), show(r));
r = await upload(cover, organizer.tok, PNG);
check('an organizer who did not create it -> 403', r.status === 403, show(r));
r = await upload(cover, lead.tok, PNG);
check('a player -> 403', is(r, 403, 'forbidden'), show(r));

const own = (await api('POST', `${C}/tournaments`, organizer.tok, {
  name: `Own cover ${tag}`, format: 'round_robin', gender: 'mixed', startDate: inDays(10), registrationDeadline: inDays(5),
})).body;
r = await upload(`${C}/tournaments/${own.id}/cover`, organizer.tok, PNG);
check('the organizer covers their own draft -> 200', r.status === 200 && IMAGE_URL.test(r.body.coverUrl), show(r));
const draftCover = r.body.coverUrl;
r = await api('DELETE', `${C}/tournaments/${own.id}`, organizer.tok);
p = await picture(draftCover);
check('deleting the draft deletes its picture', r.status === 204 && p.status === 404, `${show(r)} ${p.status}`);

r = await api('POST', `${C}/tournaments/${tour.id}/cancel`, admin.tok);
r = await upload(cover, admin.tok, JPEG, { type: 'image/jpeg' });
check('every status, cancelled too -> 200', r.status === 200 && r.body.coverUrl !== bigCover, show(r));
p = await picture(bigCover);
check('the old cover is deleted', p.status === 404, String(p.status));
const lastCover = r.body.coverUrl;
r = await api('DELETE', cover, admin.tok);
check('remove the cover -> 204', r.status === 204, show(r));
r = await api('GET', `${C}/tournaments/${tour.id}`);
check('no cover any more', r.body.coverUrl === null && (await picture(lastCover)).status === 404, show(r));

finish();
