'use strict';
(function () {
  var TOKEN_KEY = 'ft_test_token';
  var PAGES = [
    ['index.html', 'Home/health'], ['tester.html', 'Generic tester'], ['ws.html', 'WebSocket'],
    ['auth.html', 'auth'], ['users.html', 'users'], ['competitions.html', 'competitions'],
    ['matches.html', 'matches'], ['stats.html', 'stats'], ['chat.html', 'chat'],
  ];

  function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function setToken(t) { try { localStorage.setItem(TOKEN_KEY, t); } catch (e) { /* ignore */ } }

  function show(text) {
    var out = document.getElementById('output');
    if (out) out.textContent = text;
  }

  // Sends one request. Returns { status, ms, text, json }.
  async function callApi(method, path, body) {
    var headers = {};
    var token = getToken();
    if (token) headers['Authorization'] = 'Bearer ' + token;
    var opts = { method: method, headers: headers };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      opts.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    var started = Date.now();
    var res = await fetch(path, opts);
    var text = await res.text();
    var json = null;
    try { json = JSON.parse(text); } catch (e) { /* not JSON */ }
    return { status: res.status, ms: Date.now() - started, text: text, json: json };
  }

  function format(method, path, r) {
    var pretty = r.json ? JSON.stringify(r.json, null, 2) : r.text;
    return method + ' ' + path + '\n=> HTTP ' + r.status + '  (' + r.ms + ' ms)\n\n' + pretty;
  }

  // If the server answered with a token (login), keep it for the next requests.
  function captureToken(r) {
    if (!r.json) return '';
    var t = r.json.token || r.json.accessToken || r.json.access_token;
    if (t) { setToken(t); refreshTokenBox(); return '\n\n[token saved automatically]'; }
    return '';
  }

  function refreshTokenBox() {
    var box = document.getElementById('tokenInput');
    var state = document.getElementById('tokenState');
    if (box) box.value = getToken();
    if (state) state.textContent = getToken() ? '(token set)' : '(no token)';
  }

  function buildNav() {
    var nav = document.getElementById('nav');
    if (!nav) return;
    var links = PAGES.map(function (p) { return '<a href="' + p[0] + '">' + p[1] + '</a>'; }).join(' | ');
    nav.innerHTML =
      '<b>ft_transcendence test pages</b><br>' + links + '<br><br>' +
      'Token: <input id="tokenInput" size="60"> ' +
      '<button type="button" id="tokenSave">Save</button> ' +
      '<button type="button" id="tokenClear">Clear</button> <span id="tokenState"></span><hr>';
    document.getElementById('tokenSave').onclick = function () { setToken(document.getElementById('tokenInput').value.trim()); refreshTokenBox(); };
    document.getElementById('tokenClear').onclick = function () { setToken(''); refreshTokenBox(); };
    refreshTokenBox();
  }

  // Makes every <form class="api"> work.
  function wireForms() {
    document.querySelectorAll('form.api').forEach(function (form) {
      form.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var method = (form.dataset.method || 'GET').toUpperCase();
        var path = form.dataset.path;
        var data = {};
        try {
          Array.prototype.forEach.call(form.elements, function (el) {
            if (!el.name || el.type === 'submit' || el.type === 'button') return;
            var v;
            if (el.type === 'checkbox') v = el.checked;
            else if (el.type === 'number') { if (el.value === '') return; v = Number(el.value); }
            else if (el.dataset.type === 'json') { if (el.value.trim() === '') return; v = JSON.parse(el.value); }
            else { if (el.value === '') return; v = el.value; }
            data[el.name] = v;
          });
        } catch (e) { show('Invalid JSON in a field: ' + e.message); return; }

        // {id} placeholders in the path are filled from inputs with the same name
        path = path.replace(/\{(\w+)\}/g, function (_m, key) {
          var val = data[key] === undefined ? '' : String(data[key]);
          delete data[key];
          return encodeURIComponent(val);
        });

        var body;
        if (method === 'GET' || method === 'DELETE') {
          var qs = new URLSearchParams(data).toString();
          if (qs) path += (path.indexOf('?') >= 0 ? '&' : '?') + qs;
        } else {
          body = data;
        }

        show('Sending ' + method + ' ' + path + ' ...');
        try {
          var r = await callApi(method, path, body);
          show(format(method, path, r) + captureToken(r));
        } catch (e) {
          show('Network error: ' + e.message);
        }
      });
    });
  }

  window.FT = { callApi: callApi, show: show, format: format, getToken: getToken };
  document.addEventListener('DOMContentLoaded', function () { buildNav(); wireForms(); });
})();