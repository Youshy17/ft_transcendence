'use strict';

// Holds the Socket.IO server so routes and consumers can push changes to browsers.
let io = null;

function setServer(server) {
  io = server;
}

function matchRoom(id) {
  return `match:${id}`;
}

function tournamentRoom(id) {
  return `tournament:${id}`;
}

// "match:updated" goes to the match room AND the tournament room (live scores page).
function matchUpdated(match) {
  return { name: 'match:updated', matchId: match.id, tournamentId: match.tournamentId, payload: { match } };
}

// Other events (event_added, event_removed, lineup_updated) go to the match room only.
function matchRoomEvent(name, matchId, payload) {
  return { name, matchId, payload };
}

// Called only AFTER commit. A socket error must never turn a saved write into an HTTP error.
function broadcastAll(changes = []) {
  if (!io) return;
  for (const change of changes) {
    try {
      let target = io.to(matchRoom(change.matchId));
      // Chained to() is a union: a client in both rooms receives the packet once.
      if (change.tournamentId) target = target.to(tournamentRoom(change.tournamentId));
      target.emit(change.name, change.payload);
    } catch (error) {
      console.error('Post-commit Socket.IO broadcast failed', change.name, error.message);
    }
  }
}

module.exports = { setServer, matchRoom, tournamentRoom, matchUpdated, matchRoomEvent, broadcastAll };
