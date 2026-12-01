const jwt = require('jsonwebtoken');
const fs = require('fs');

const [
  role = 'player',
  sub = '00000000-0000-0000-0000-000000000001',
  email = `${role}-${sub.slice(0, 8)}@mail.com`,
] = process.argv.slice(2);

const roles = role.split(',');

const privateKey = fs.readFileSync('keys/private.pem');

const token = jwt.sign(
  { sub, email, role: roles },
  privateKey,
  { algorithm: 'RS256', expiresIn: '7d', issuer: 'auth-service' },
);

console.log(token);
