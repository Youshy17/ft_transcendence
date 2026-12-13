// `online` in the friends list, with a fake chat-service next to a second user-service.
// Run: node services/user-service/scripts/e2e-presence.mjs
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { api, check, finish, makePlayers, ROOT, show, U } from './e2e-lib.mjs';

const [ana, bob, cam] = await makePlayers('on', 3);
for (const friend of [bob, cam]) {
  const { body } = await api('POST', `${U}/friends/requests`, ana.tok, { addresseeId: friend.id });
  await api('PATCH', `${U}/friends/requests/${body.id}/accept`, friend.tok);
}

const child = spawn('docker', ['compose', 'exec', '-T', '-e', 'PORT=3999', '-e', 'CHAT_SERVICE_URL=http://127.0.0.1:4999',
  '-e', 'RABBITMQ_URL=', 'user-service', 'node', 'scripts/fake-chat.cjs'], { cwd: ROOT, stdio: ['pipe', 'pipe', 'ignore'] });
const answers = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
const next = async () => {
  for (;;) {
    const { value, done } = await answers.next();
    if (done) throw new Error('the second user-service stopped');
    if (value.startsWith('@@')) return JSON.parse(value.slice(2));
  }
};
const friends = async (chat) => {
  child.stdin.write(`${JSON.stringify({ ...chat, token: ana.tok })}\n`);
  const r = await next();
  return { ...r, online: Object.fromEntries((r.body.items ?? []).map((f) => [f.friend.id, f.online])) };
};
await next();

let r = await friends({ mode: 'ok', online: { [bob.id]: true } });
check('true for the one online, false for the other', r.online[bob.id] === true && r.online[cam.id] === false, show(r));
r = await friends({ online: {} });
check('nobody online: false', r.online[bob.id] === false && r.online[cam.id] === false, show(r));
r = await friends({ mode: 'error' });
check('chat-service fails: the list still answers, with null', r.status === 200 && r.body.total === 2 && r.online[bob.id] === null, show(r));
r = await friends({ mode: 'hang' });
check(`chat-service hangs: null after 3 s (${r.ms} ms)`, r.status === 200 && r.online[cam.id] === null && r.ms < 4000, show(r));
r = await friends({ mode: 'ok', online: { [cam.id]: true } });
check('it comes back', r.online[cam.id] === true, show(r));
child.stdin.end();

r = await api('GET', `${U}/friends`, ana.tok);
check('the real service: true, false or null', r.status === 200 && r.body.items.every((f) => [true, false, null].includes(f.online)), show(r));
console.log(`  (the real chat-service gives: ${r.body.items[0].online})`);

finish();
