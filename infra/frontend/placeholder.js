'use strict';
const http = require('http');

const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>ft_transcendence</title></head>
<body style="font-family:sans-serif;max-width:640px;margin:3rem auto">
<h1>ft_transcendence</h1>
<p>The infrastructure works: you are seeing this page through <b>Caddy → frontend container</b>.</p>
<p>The front-end project has not been created yet (the <code>frontend/</code> folder is empty).</p>
<ul>
  <li>Front-end dev: see "Front-end handbook" in the README.</li>
  <li>Back-end devs: open the <a href="/test/">HTML test pages</a>.</li>
</ul>
</body></html>`;

http
  .createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  })
  .listen(4200, () => console.log('[frontend] placeholder listening on 4200'));