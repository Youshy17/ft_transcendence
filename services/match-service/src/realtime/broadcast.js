'use strict';

let io = null;

// Saves the Socket.IO server, so that the routes and the consumer can send changes to the browsers.
function setServer(server) {
  io = server;
}

// Returns the name of the room that follows one match.
function matchRoom(id) {
  return `match:${id}`;
}

// Returns the name of the room that follows all the matches of one tournament.
function tournamentRoom(id) {
  return `tournament:${id}`;
}

// Builds the "match:updated" message, sent to the match room and to the tournament room.
function matchUpdated(match) {
  return { name: 'match:updated', matchId: match.id, tournamentId: match.tournamentId, payload: { match } };
}

// Builds a message that is sent to the match room only.
function matchRoomEvent(name, matchId, payload) {
  return { name, matchId, payload };
}

// Sends the changes to the browsers, without failing the request if Socket.IO has an error.
function broadcastAll(changes = []) {
  if (!io) {
    return;
  }
  for (const change of changes) {
    try {
      let target = io.to(matchRoom(change.matchId));
      if (change.tournamentId) {
        target = target.to(tournamentRoom(change.tournamentId));
      }
      target.emit(change.name, change.payload);
    } catch (error) {
      console.error('Post-commit Socket.IO broadcast failed', change.name, error.message);
    }
  }
}

module.exports = { setServer, matchRoom, tournamentRoom, matchUpdated, matchRoomEvent, broadcastAll };
