'use strict';

// Minimal Cookie header parser (Express does not parse cookies on its own).
function parseCookies(header) {
  const cookies = Object.create(null);
  if (typeof header !== 'string') return cookies;

  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 1) continue;
    const name = part.slice(0, index).trim();
    if (!name || Object.prototype.hasOwnProperty.call(cookies, name)) continue;
    try {
      cookies[name] = decodeURIComponent(part.slice(index + 1).trim());
    } catch (_error) {
      // a malformed value is ignored, not fatal
    }
  }
  return cookies;
}

module.exports = { parseCookies };


