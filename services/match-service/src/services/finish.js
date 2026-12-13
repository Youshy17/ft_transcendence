'use strict';
const { ApiError } = require('../lib/errors');
function finishResult(match, body) {
  const { decidedBy = 'regular', penaltiesHome, penaltiesAway } = body;
  const tied = match.homeScore === match.awayScore;
  const penalties = decidedBy === 'penalties';
  const provided = penaltiesHome !== undefined || penaltiesAway !== undefined;
  const fail = (code,message) => { throw new ApiError(422,code,message); };
  if ((!match.knockout || !tied) && (penalties || provided)) fail('penalties_not_allowed','Penalties require a tied knockout match.');
  if (!penalties && provided) fail('penalties_not_allowed','Penalty scores require decidedBy penalties.');
  if (match.knockout && tied) {
    if (!penalties || !Number.isInteger(penaltiesHome) || !Number.isInteger(penaltiesAway) || penaltiesHome < 0 || penaltiesAway < 0) fail('knockout_needs_winner','A tied knockout requires penalty scores.');
    if (penaltiesHome === penaltiesAway) fail('penalties_must_differ','Penalty scores must differ.');
    return { decidedBy:'penalties',penaltiesHome,penaltiesAway,winnerTeamId:penaltiesHome>penaltiesAway?match.homeTeamId:match.awayTeamId };
  }
  return { decidedBy:match.knockout?decidedBy:'regular', penaltiesHome:null,penaltiesAway:null,winnerTeamId:tied?null:match.homeScore>match.awayScore?match.homeTeamId:match.awayTeamId };
}
module.exports = { finishResult };
