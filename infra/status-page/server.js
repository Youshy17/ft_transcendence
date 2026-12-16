'use strict';
const http = require('http');
const net = require('net');

const PORT = Number(process.env.PORT || 8080);
const INTERVAL = Number(process.env.INTERVAL_MS || 10000);

// SERVICES="name=http://host:port/path,name2=http://..."
const targets = (process.env.SERVICES || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
  .map((entry) => {
    const i = entry.indexOf('=');
    return { name: entry.slice(0, i), url: entry.slice(i + 1) };
  });

const state = new Map(
  targets.map((t) => [t.name, { name: t.name, status: 'unknown', latencyMs: null, checkedAt: null, detail: '' }]),
);

// "tcp://host:port" targets only check that the port accepts connections
function tcpCheck(urlString) {
  const u = new URL(urlString);
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host: u.hostname, port: Number(u.port) });
    socket.setTimeout(3000);
    socket.on('connect', () => { socket.destroy(); resolve(); });
    socket.on('timeout', () => { socket.destroy(); reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })); });
    socket.on('error', reject);
  });
}

async function probe(t) {
  const started = Date.now();
  try {
    if (t.url.startsWith('tcp://')) {
      await tcpCheck(t.url);
      state.set(t.name, { name: t.name, status: 'up', latencyMs: Date.now() - started, checkedAt: new Date().toISOString(), detail: 'port open' });
      return;
    }
    const res = await fetch(t.url, { signal: AbortSignal.timeout(3000) });
    state.set(t.name, {
      name: t.name,
      status: res.ok ? 'up' : 'down',
      latencyMs: Date.now() - started,
      checkedAt: new Date().toISOString(),
      detail: `HTTP ${res.status}`,
    });
  } catch (err) {
    state.set(t.name, {
      name: t.name,
      status: 'down',
      latencyMs: null,
      checkedAt: new Date().toISOString(),
      detail: err.name === 'TimeoutError' ? 'timeout' : String(err.cause?.code || err.message),
    });
  }
}

async function pollAll() {
  await Promise.all(targets.map(probe));
}
pollAll();
setInterval(pollAll, INTERVAL);

function snapshot() {
  const services = [...state.values()];
  const up = services.filter((s) => s.status === 'up').length;
  const overall = up === services.length ? 'operational' : up === 0 ? 'outage' : 'degraded';
  return { overall, services, generatedAt: new Date().toISOString() };
}

function page(s) {
  const color = { operational: '#16a34a', degraded: '#d97706', outage: '#dc2626' }[s.overall];
  const rows = s.services
    .map(
      (x) => `<tr><td>${x.name}</td>
      <td style="color:${x.status === 'up' ? '#16a34a' : '#dc2626'}">● ${x.status}</td>
      <td>${x.latencyMs ?? '-'} ms</td><td>${x.detail}</td></tr>`,
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="10">
<title>Status</title><style>body{font-family:system-ui;max-width:720px;margin:3rem auto;padding:0 1rem}
table{width:100%;border-collapse:collapse}td,th{padding:.5rem;border-bottom:1px solid #ddd;text-align:left}</style></head>
<body><h1>ft_transcendence status</h1><h2 style="color:${color}">${s.overall.toUpperCase()}</h2>
<table><tr><th>Service</th><th>State</th><th>Latency</th><th>Detail</th></tr>${rows}</table>
<p style="color:#666">Updated ${s.generatedAt} (refreshes every 10 s)</p></body></html>`;
}

http
  .createServer((req, res) => {
    if (req.url === '/healthz') return res.end('ok');
    const s = snapshot();
    if (req.url === '/api/status') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(s));
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(page(s));
  })
  .listen(PORT, () => console.log(JSON.stringify({ msg: 'status-page listening', port: PORT, targets: targets.length })));
