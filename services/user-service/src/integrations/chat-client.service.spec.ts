import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it } from 'vitest';
import { ChatClient } from './chat-client.service.js';

let server: Server;
async function clientFor(listener: RequestListener) {
  server = createServer(listener);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  process.env.CHAT_SERVICE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  return new ChatClient();
}
const answer = (status: number, body: string): RequestListener => (_req, res) => res.writeHead(status).end(body);
afterEach(() => { server.closeAllConnections(); server.close(); });

it('returns who is online, and asks with one list of ids', async () => {
  let url = '';
  const chat = await clientFor((req, res) => { url = req.url; res.end('{"online":{"a":true,"b":false,"x":true}}'); });
  expect(await chat.online(['a', 'b', 'c'])).toEqual(new Set(['a']));
  expect(url).toBe('/internal/presence?userIds=a,b,c');
});
it('does not call for an empty list', async () => {
  const chat = await clientFor(answer(500, ''));
  expect(await chat.online([])).toEqual(new Set());
});
it.each([
  ['404', answer(404, '{"error":"not_found"}')],
  ['500', answer(500, 'x')],
  ['not JSON', answer(200, '<html>')],
  ['another shape', answer(200, '{"users":[]}')],
  ['null', answer(200, 'null')],
  ['a broken connection', ((req) => req.socket.destroy()) as RequestListener],
])('gives null on %s', async (_name, listener) => {
  expect(await (await clientFor(listener)).online(['a'])).toBeNull();
});
it('gives up after 3 seconds', async () => {
  const chat = await clientFor(() => {});
  const start = Date.now();
  expect(await chat.online(['a'])).toBeNull();
  expect(Date.now() - start).toBeLessThan(4000);
});
