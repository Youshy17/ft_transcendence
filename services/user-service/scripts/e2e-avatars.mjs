// Avatar upload, replacement, removal and download. Restarts user-service once.
// Run: node services/user-service/scripts/e2e-avatars.mjs
import { randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { api, BASE, check, docker, finish, is, makePlayers, rabbitTap, ROOT, show, sleep, token, U } from './e2e-lib.mjs';

const [ana, bob] = await makePlayers('av', 2);
const tap = await rabbitTap();
const HEAD = { png: '89504e470d0a1a0a', jpg: 'ffd8ffe0', webp: '524946460000000057454250' };
/** bytes that start like an image of this type */
const image = (ext, size = 1000) => Buffer.concat([Buffer.from(HEAD[ext], 'hex'), randomBytes(size)]).subarray(0, size);

async function upload(who, data, { field = 'file', name = 'me.png', type = 'image/png' } = {}) {
  const form = new FormData();
  form.append(field, new Blob([data], { type }), name);
  const res = await fetch(`${BASE}${U}/me/avatar`, { method: 'PUT', headers: { Authorization: `Bearer ${who.tok}` }, body: form });
  return { status: res.status, body: await res.json().catch(() => null) };
}
async function download(url) {
  const res = await fetch(BASE + url);
  return { status: res.status, type: res.headers.get('content-type'), cache: res.headers.get('cache-control'), data: Buffer.from(await res.arrayBuffer()) };
}
const files = () => execFileSync('docker', ['compose', 'exec', '-T', 'user-service', 'ls', '/data/avatars'], { cwd: ROOT }).toString().split('\n').filter((f) => f.startsWith(ana.id));
const myUrl = async () => (await api('GET', `${U}/me`, ana.tok)).body.avatarUrl;
const DEFAULT = `${U}/avatars/default.png`;
let r, d;

console.log('\n# default picture');
check('a new profile shows the default picture', (await myUrl()) === DEFAULT, await myUrl());
d = await download(DEFAULT);
check('it is a png, cached for a day, without a token', d.status === 200 && d.type === 'image/png' && d.cache.includes('max-age=86400') && d.data.length > 500, JSON.stringify({ ...d, data: d.data.length }));

console.log('\n# upload');
await tap.take();
const types = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
for (const [ext, type] of Object.entries(types)) {
  const data = image(ext);
  r = await upload(ana, data, { name: 'wrong-name.txt', type: 'text/plain' });
  d = r.status === 200 ? await download(r.body.avatarUrl) : {};
  check(`${ext}: recognised by its bytes, comes back unchanged as ${type}`, r.body.avatarUrl?.endsWith(`.${ext}`) && d.type === type && d.data.equals(data), show(r));
}
const events = (await tap.take()).filter((e) => e.key === 'user.profile_updated');
check('each upload publishes user.profile_updated', events.length === 3 && events.every((e) => e.event.fields.join() === 'avatarUrl' && e.event.userId === ana.id), JSON.stringify(events));
check('only the last file is kept on the disk', files().length === 1, files().join());
r = await api('GET', `${U}/${ana.id}`);
check('everyone sees the new address', r.body.avatarUrl === (await myUrl()) && !('avatarFile' in r.body) && !('avatar' in r.body), show(r));
await Promise.all(Array.from({ length: 8 }, () => upload(ana, image('png'))));
check('8 uploads at once leave one file, the one in the profile', files().length === 1 && (await myUrl()).endsWith(files()[0]), files().join());

console.log('\n# refused');
const before = await myUrl();
r = await upload(ana, image('png', 2 * 1024 * 1024));
check('exactly 2 MB is accepted', r.status === 200, show(r));
const kept = r.body.avatarUrl;
check('and replaced the old one', kept !== before && (await download(before)).status === 404);
r = await upload(ana, image('png', 2 * 1024 * 1024 + 1));
check('one byte more -> 413 avatar_too_large with maxBytes', is(r, 413, 'avatar_too_large') && r.body.details.maxBytes === 2097152, show(r));
r = await upload(ana, image('png', 3 * 1024 * 1024));
check('3 MB -> 413 avatar_too_large', is(r, 413, 'avatar_too_large'), show(r));
for (const [name, data] of [['a text file', 'hello'], ['an svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'], ['a gif', 'GIF89a....'], ['an empty file', '']]) {
  r = await upload(ana, data, { name: 'photo.png' });
  check(`${name} called photo.png -> 415 avatar_type_not_allowed`, is(r, 415, 'avatar_type_not_allowed'), show(r));
}
r = await upload(ana, image('png'), { field: 'picture' });
check('another field name -> 400 avatar_missing', is(r, 400, 'avatar_missing'), show(r));
r = await api('PUT', `${U}/me/avatar`, ana.tok, { file: 'x' });
check('JSON instead of a form -> 400 avatar_missing', is(r, 400, 'avatar_missing'), show(r));
r = await upload({ tok: 'bad' }, image('png'));
check('bad token -> 401', is(r, 401, 'invalid_token'), show(r));
const nobody = randomUUID();
r = await upload({ tok: token('player', nobody) }, image('png'));
check('no profile yet -> 404 user_not_found', is(r, 404, 'user_not_found'), show(r));
check('refused uploads change nothing', (await myUrl()) === kept && files().length === 1);
for (const name of ['..%2f..%2fapp%2fpackage.json', '..%2f..%2fetc%2fpasswd', `${randomUUID()}-00000000.png`, 'x.png']) {
  r = await api('GET', `${U}/avatars/${name}`);
  check(`GET /avatars/${name} -> 404`, r.status === 404 && !JSON.stringify(r.body).includes('root:'), show(r));
}
r = await api('PATCH', `${U}/me`, ana.tok, { avatarFile: '../x', avatar: 'http://x.y/z.png', bio: 'b' });
check('PATCH /me cannot set the picture', r.status === 200 && r.body.avatarUrl === kept, show(r));

console.log('\n# restart and removal');
docker('restart', 'user-service');
for (let i = 0; i < 60 && (await api('GET', `${U}/health`)).status !== 200; i++) await sleep(1000);
d = await download(kept);
check('the picture survives a restart', d.status === 200 && d.data.length === 2 * 1024 * 1024);
check('remove -> 204, back to the default', (await api('DELETE', `${U}/me/avatar`, ana.tok)).status === 204 && (await myUrl()) === DEFAULT && files().length === 0);
await tap.take();
check('remove twice -> 204, without an event', (await api('DELETE', `${U}/me/avatar`, ana.tok)).status === 204 && !(await tap.take()).some((e) => e.key.startsWith('user.')));
check('bob still has the default picture', (await api('GET', `${U}/${bob.id}`)).body.avatarUrl === DEFAULT);

tap.close();
finish();
