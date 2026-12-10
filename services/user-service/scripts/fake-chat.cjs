// Runs INSIDE the user-service container (e2e-presence.mjs starts it with docker compose exec):
// a fake chat-service, and a second user-service that talks to it. The real ones are not touched.
// Reads one JSON command per line: {mode, online} changes the fake answer, {token} asks for GET /friends.
const http = require('node:http');
const readline = require('node:readline');

let state = { mode: 'ok', online: {} };
http.createServer((_req, res) => {
  if (state.mode === 'ok') res.end(JSON.stringify({ online: state.online }));
  if (state.mode === 'error') res.writeHead(500).end();
  // 'hang': never answers
}).listen(Number(new URL(process.env.CHAT_SERVICE_URL).port));

console.log = () => {};
require('../dist/main.js');

const base = `http://127.0.0.1:${process.env.PORT}/api/users`;
const say = (data) => process.stdout.write(`@@${JSON.stringify(data)}\n`);
(async () => {
  while (!(await fetch(`${base}/health`).then((r) => r.ok, () => false))) await new Promise((r) => setTimeout(r, 200));
  say('ready');
  for await (const line of readline.createInterface({ input: process.stdin })) {
    const { token, ...change } = JSON.parse(line);
    Object.assign(state, change);
    if (!token) continue;
    const start = Date.now();
    const res = await fetch(`${base}/friends`, { headers: { Authorization: `Bearer ${token}` } });
    say({ status: res.status, body: await res.json(), ms: Date.now() - start });
  }
  process.exit(0);
})();
