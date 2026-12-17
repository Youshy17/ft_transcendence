'use strict';
let io=null;
function initializeBroadcast(server) { io=server; }
function matchRoom(id) { return `match:${id}`; }
function tournamentRoom(id) { return `tournament:${id}`; }
function matchUpdated(match) {
  return {name:'match:updated',matchId:match.id,tournamentId:match.tournamentId,payload:{match}};
}
function matchRoomEvent(name,matchId,payload) {
  return {name,matchId,payload};
}
// Called only after commit. Realtime failure must not turn a committed write into an HTTP error.
function broadcastAll(changes=[]) {
  if(!io) return;
  for(const change of changes) {
    try {
      let target=io.to(matchRoom(change.matchId));
      // Chained to() calls form a union: a client in both rooms gets one packet.
      if(change.tournamentId) target=target.to(tournamentRoom(change.tournamentId));
      target.emit(change.name,change.payload);
    } catch(error) { console.error('Post-commit Socket.IO broadcast failed',change.name,error.message); }
  }
}
module.exports={initializeBroadcast,matchRoom,tournamentRoom,matchUpdated,matchRoomEvent,broadcastAll};
