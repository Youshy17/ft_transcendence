// Shared helpers for the end-to-end scripts. They go through Caddy, so the stack must be running.
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { createInterface } from 'node:readline';

export const ROOT = path.resolve(import.meta.dirname, '../../..');
export const BASE = 'http://localhost:8080';
export const C = '/api/competitions';
export const tag = Date.now().toString(36);
export const inDays = (d) => new Date(Date.now() + d * 86400_000).toISOString();
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
export const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name} ${extra}`); }
};
export const finish = () => {
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
};
export const show = (r) => `[${r.status}] ${JSON.stringify(r.body).slice(0, 400)}`;
/** r has this status and, if given, this error code */
export const is = (r, status, error) => r.status === status && (!error || r.body?.error === error);

export const token = (role, sub) =>
  execFileSync('node', [`${ROOT}/services/user-service/scripts/fake-token.cjs`, role, sub], {
    stdio: ['ignore', 'pipe', 'ignore'],
  }).toString().trim();

export async function api(method, p, tok, body, headers = {}) {
  const res = await fetch(BASE + p, {
    method,
    headers: {
      ...(tok && { Authorization: `Bearer ${tok}` }),
      ...(body && { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json, headers: res.headers };
}

/** a GET from inside the Docker network (for /internal routes) */
export const internal = (fromSvc, url) =>
  JSON.parse(execFileSync('docker', ['compose', 'exec', '-T', fromSvc, 'node', '-e',
    `fetch(${JSON.stringify(url)}).then(async r=>console.log(JSON.stringify({status:r.status,body:await r.json().catch(()=>null)})))`],
    { cwd: ROOT }).toString());
export const docker = (...args) => execFileSync('docker', ['compose', ...args], { cwd: ROOT, stdio: 'ignore' });

export function makeAdmin() {
  const id = randomUUID();
  return { id, tok: token('admin', id) };
}

/** a user in user-service, with a player profile unless profile = false */
export async function makePlayer(name, { profile = true, gender = 'male' } = {}) {
  const id = randomUUID();
  const tok = token('player', id);
  const u = await api('POST', '/api/users/me', tok, {
    firstName: 'T', lastName: 'Player', username: `${name}_${tag}`, dateOfBirth: '2000-01-01', nationality: 'MA',
  });
  if (u.status !== 201) throw new Error(`user ${name}: ${show(u)}`);
  if (profile) {
    const p = await api('POST', '/api/users/players/me', tok, {
      position: 'midfielder', preferredFoot: 'right', height: 180, weight: 75, jerseyNumber: 8, gender,
    });
    if (p.status !== 201) throw new Error(`profile ${name}: ${show(p)}`);
  }
  return { id, tok };
}
export const makePlayers = (prefix, n) =>
  Promise.all(Array.from({ length: n }, (_, i) => makePlayer(`${prefix}${i + 1}`)));

/** creates and opens a tournament */
export async function openTournament(admin, data = {}) {
  const r = await api('POST', `${C}/tournaments`, admin.tok, {
    name: `Cup ${tag}`, format: 'single_elimination', gender: 'mixed', startDate: inDays(10), registrationDeadline: inDays(5),
    minTeams: 2, maxTeams: 16, minPlayersPerTeam: 1, maxPlayersPerTeam: 5, ...data,
  });
  if (r.status !== 201) throw new Error(`tournament: ${show(r)}`);
  const o = await api('POST', `${C}/tournaments/${r.body.id}/open`, admin.tok);
  if (o.status !== 200) throw new Error(`open: ${show(o)}`);
  return o.body;
}

/** one approved team led by player */
export async function approvedTeam(admin, tournamentId, player, name) {
  const r = await api('POST', `${C}/tournaments/${tournamentId}/teams`, player.tok, { name });
  if (r.status !== 201) throw new Error(`team ${name}: ${show(r)}`);
  const s = await api('POST', `${C}/teams/${r.body.id}/submit`, player.tok);
  if (s.status !== 200) throw new Error(`submit ${name}: ${show(s)}`);
  const a = await api('POST', `${C}/teams/${r.body.id}/approve`, admin.tok);
  if (a.status !== 200) throw new Error(`approve ${name}: ${show(a)}`);
  return a.body;
}

/** listens to every event on ft.events, and can publish as another service */
export async function rabbitTap() {
  const child = spawn('docker', ['compose', 'exec', '-T', 'competition-service', 'node', 'scripts/rabbit-tap.cjs'], {
    cwd: ROOT, stdio: ['pipe', 'pipe', 'inherit'],
  });
  const seen = [];
  let ready;
  const started = new Promise((r) => { ready = r; });
  createInterface({ input: child.stdout }).on('line', (line) => {
    const msg = JSON.parse(line);
    if (msg.key === 'ready') ready(); else seen.push(msg);
  });
  await started;
  return {
    seen,
    publish: (key, event) => child.stdin.write(`${JSON.stringify({ key, event })}\n`),
    publishRaw: (key, raw) => child.stdin.write(`${JSON.stringify({ key, raw })}\n`),
    /** waits until no new event arrived for a moment, then returns and forgets what was seen */
    async take() {
      let n;
      do { n = seen.length; await sleep(400); } while (seen.length !== n);
      return seen.splice(0);
    },
    close: () => child.stdin.end(),
  };
}
