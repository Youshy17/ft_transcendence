'use strict';
const { Server } = require('socket.io');
const { verifyAccessToken } = require('../lib/jwt');

// Browser: io({ path: '/ws/notifications/socket.io', auth: { token } })
// A token is REQUIRED (notifications are private). Each socket joins the room of its user,
// so every tab of the same user gets the same pushes.
const PATH = '/ws/notifications/socket.io';
let io = null;

const userRoom = (userId) => `user:${userId}`;

function attach(httpServer, logger) {
  io = new Server(httpServer, { path: PATH, maxHttpBufferSize: 16 * 1024 });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    try {
      if (typeof token !== 'string' || !token) throw new Error('missing token');
      socket.data.user = verifyAccessToken(token);
      return next();
    } catch (_err) {
      return next(new Error('invalid_token')); // the client sees connect_error "invalid_token"
    }
  });

  io.on('connection', (socket) => {
    const { sub, exp } = socket.data.user;
    socket.join(userRoom(sub));
    // When the access token expires, close the connection (not socket.disconnect(): after that
    // the client would not reconnect by itself). The client reconnects and sends a fresh token.
    const msLeft = exp * 1000 - Date.now();
    const timer = setTimeout(() => socket.conn.close(), Math.max(msLeft, 0));
    socket.on('disconnect', () => clearTimeout(timer));
  });

  logger.info({ path: PATH }, 'Socket.IO ready');
  return io;
}

// Sends an event to every open tab of one user. Silently does nothing before attach().
function toUser(userId, event, body) {
  if (io) io.to(userRoom(userId)).emit(event, body);
}

async function close() {
  if (io) await io.close();
}

module.exports = { PATH, attach, toUser, close };
