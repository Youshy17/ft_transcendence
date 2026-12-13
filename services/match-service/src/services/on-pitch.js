'use strict';
const { ApiError } = require('../lib/errors');
function fail(code,message,details={}) { throw new ApiError(422,code,message,details); }
function assertTeam(match,teamId) {
  if (teamId !== match.homeTeamId && teamId !== match.awayTeamId) fail('team_not_in_match','Team is not in this match.',{teamId});
}
// Replay active history chronologically. All changes to this history hold the match row lock.
function replay(match,lineups,events) {
  const teams = new Map(); const active = new Set(); const bench = new Set(); const used = new Set();
  for (const row of lineups) {
    teams.set(row.userId,row.teamId);
    if (row.role === 'starter') { active.add(row.userId); used.add(row.userId); }
    else bench.add(row.userId);
  }
  function onPitch(id,team) {
    if (!active.has(id) || teams.get(id) !== team) fail('player_not_on_pitch','This player is not on the pitch for this team.',{playerId:id});
  }
  for (const e of events) {
    if (e.deletedAt) continue;
    assertTeam(match,e.teamId);
    const scorerTeam = e.ownGoal ? (e.teamId===match.homeTeamId?match.awayTeamId:match.homeTeamId) : e.teamId;
    onPitch(e.playerId, e.type==='goal'?scorerTeam:e.teamId);
    if (e.type === 'goal' && e.assistPlayerId) {
      if (e.ownGoal || e.assistPlayerId === e.playerId || teams.get(e.assistPlayerId) !== e.teamId || !active.has(e.assistPlayerId)) fail('invalid_assist','Invalid assister.',{playerId:e.assistPlayerId});
    }
    if (e.type === 'card' && e.card === 'red') active.delete(e.playerId);
    if (e.type === 'substitution') {
      if (!bench.has(e.playerInId) || teams.get(e.playerInId) !== e.teamId) fail('player_not_on_bench','Player is not on this team’s bench.',{playerId:e.playerInId});
      if (used.has(e.playerInId)) fail('player_already_used','Substitute already entered.',{playerId:e.playerInId});
      active.delete(e.playerId); active.add(e.playerInId); used.add(e.playerInId);
    }
  }
  return { active, used };
}
function orderEvents(events) { return [...events].sort((a,b)=>a.minute-b.minute || new Date(a.createdAt)-new Date(b.createdAt) || a.id.localeCompare(b.id)); }
function score(match,events) {
  const goals=events.filter(e=>e.type==='goal'&&!e.deletedAt);
  return {homeScore:goals.filter(e=>e.teamId===match.homeTeamId).length,awayScore:goals.filter(e=>e.teamId===match.awayTeamId).length};
}
module.exports = { replay, orderEvents, score, assertTeam };
