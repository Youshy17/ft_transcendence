'use strict';
function groupLineups(match,rows) {
  function group(teamId) {
    const players=rows.filter(r=>r.teamId===teamId);
    return {teamId,starters:players.filter(r=>r.role==='starter').map(r=>r.userId).sort(),bench:players.filter(r=>r.role==='bench').map(r=>r.userId).sort()};
  }
  return {home:group(match.homeTeamId),away:group(match.awayTeamId)};
}
function allPlayers(rows) { return rows.map(r=>r.userId); }
module.exports={groupLineups,allPlayers};
