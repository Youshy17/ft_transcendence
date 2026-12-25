'use strict';
const { AppError } = require('./errors');

// Pure football rules: no database, no HTTP. Easy to read and to test.

function ruleError(code, message, details = {}) {
  return new AppError(422, code, message, details);
}

function assertTeamInMatch(match, teamId) {
  if (teamId !== match.homeTeamId && teamId !== match.awayTeamId) {
    throw ruleError('team_not_in_match', 'Team is not in this match.', { teamId });
  }
}

function otherTeam(match, teamId) {
  return teamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
}

// Sort by minute, then creation time, then id (stable order for the timeline).
function sortEvents(events) {
  return [...events].sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    const timeDiff = new Date(a.createdAt) - new Date(b.createdAt);
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });
}

// Replays the whole timeline from the lineups and throws a 422 at the first impossible event
// (player not on the pitch, substitute already used, ...). We replay EVERYTHING so that a
// backdated event cannot make a later event invalid.
function replayTimeline(match, lineupRows, events) {
  const teamOf = new Map();   // userId -> teamId
  const onPitch = new Set();  // players currently playing
  const bench = new Set();    // players who started on the bench
  const used = new Set();     // players who have been on the pitch at some point
  const yellows = new Map();  // userId -> yellow cards so far

  for (const row of lineupRows) {
    teamOf.set(row.userId, row.teamId);
    if (row.role === 'starter') {
      onPitch.add(row.userId);
      used.add(row.userId);
    } else {
      bench.add(row.userId);
    }
  }

  function assertOnPitch(playerId, teamId) {
    if (!onPitch.has(playerId) || teamOf.get(playerId) !== teamId) {
      throw ruleError('player_not_on_pitch', 'This player is not on the pitch for this team.', { playerId });
    }
  }

  for (const e of events) {
    if (e.deletedAt) continue;
    assertTeamInMatch(match, e.teamId);

    if (e.type === 'goal') {
      // An own goal counts for teamId but is scored by a player of the OTHER team.
      const scorerTeam = e.ownGoal ? otherTeam(match, e.teamId) : e.teamId;
      assertOnPitch(e.playerId, scorerTeam);

      if (e.assistPlayerId) {
        const badAssist = e.ownGoal
          || e.assistPlayerId === e.playerId
          || teamOf.get(e.assistPlayerId) !== e.teamId
          || !onPitch.has(e.assistPlayerId);
        if (badAssist) throw ruleError('invalid_assist', 'Invalid assister.', { playerId: e.assistPlayerId });
      }
    }

    if (e.type === 'card') {
      assertOnPitch(e.playerId, e.teamId);
      // A red card, or a SECOND yellow, sends the player off: any later event by them fails.
      if (e.card === 'yellow') yellows.set(e.playerId, (yellows.get(e.playerId) || 0) + 1);
      if (e.card === 'red' || yellows.get(e.playerId) >= 2) onPitch.delete(e.playerId);
    }

    if (e.type === 'substitution') {
      assertOnPitch(e.playerId, e.teamId); // playerId = the player going off
      if (!bench.has(e.playerInId) || teamOf.get(e.playerInId) !== e.teamId) {
        throw ruleError('player_not_on_bench', 'Player is not on this team’s bench.', { playerId: e.playerInId });
      }
      if (used.has(e.playerInId)) {
        throw ruleError('player_already_used', 'Substitute already entered.', { playerId: e.playerInId });
      }
      onPitch.delete(e.playerId);
      onPitch.add(e.playerInId);
      used.add(e.playerInId);
    }
  }
}

// true when this yellow card is the player's second one (= sent off, like a red).
// events = the active timeline BEFORE this card.
function isSecondYellow(events, card) {
  if (card.type !== 'card' || card.card !== 'yellow') return false;
  return events.some((e) => !e.deletedAt && e.type === 'card' && e.card === 'yellow' && e.playerId === card.playerId);
}

// Score = number of active goals per team (an own goal already has teamId = the team that benefits).
function computeScore(match, events) {
  const goals = events.filter((e) => e.type === 'goal' && !e.deletedAt);
  return {
    homeScore: goals.filter((e) => e.teamId === match.homeTeamId).length,
    awayScore: goals.filter((e) => e.teamId === match.awayTeamId).length,
  };
}

// Decides decidedBy / penalties / winner when a match finishes.
// match must already hold the final homeScore/awayScore.
function finishResult(match, body) {
  const { decidedBy = 'regular', penaltiesHome, penaltiesAway } = body;
  const tied = match.homeScore === match.awayScore;
  const wantsPenalties = decidedBy === 'penalties';
  const sentPenaltyScores = penaltiesHome !== undefined || penaltiesAway !== undefined;

  if ((!match.knockout || !tied) && (wantsPenalties || sentPenaltyScores)) {
    throw ruleError('penalties_not_allowed', 'Penalties require a tied knockout match.');
  }
  if (!wantsPenalties && sentPenaltyScores) {
    throw ruleError('penalties_not_allowed', 'Penalty scores require decidedBy penalties.');
  }

  // A knockout cannot end in a draw: penalties decide it.
  if (match.knockout && tied) {
    const validScores = Number.isInteger(penaltiesHome) && Number.isInteger(penaltiesAway)
      && penaltiesHome >= 0 && penaltiesAway >= 0;
    if (!wantsPenalties || !validScores) {
      throw ruleError('knockout_needs_winner', 'A tied knockout requires penalty scores.');
    }
    if (penaltiesHome === penaltiesAway) {
      throw ruleError('penalties_must_differ', 'Penalty scores must differ.');
    }
    return {
      decidedBy: 'penalties',
      penaltiesHome,
      penaltiesAway,
      winnerTeamId: penaltiesHome > penaltiesAway ? match.homeTeamId : match.awayTeamId,
    };
  }

  let winnerTeamId = null;
  if (match.homeScore > match.awayScore) winnerTeamId = match.homeTeamId;
  if (match.awayScore > match.homeScore) winnerTeamId = match.awayTeamId;

  return {
    decidedBy: match.knockout ? decidedBy : 'regular',
    penaltiesHome: null,
    penaltiesAway: null,
    winnerTeamId,
  };
}

// The result of a finished match after a correction. score = its goals counted again.
// body = the corrected fields that were sent (decidedBy, penaltiesHome, penaltiesAway, awardedTo);
// a field that was not sent keeps the match's current value.
// An award gives the win to that team whatever the score. Otherwise the finish rules apply again,
// so a knockout that ends level still needs penalty scores.
function correctedResult(match, score, body) {
  const awardedTo = 'awardedTo' in body ? body.awardedTo : (match.awarded ? match.winnerTeamId : null);
  if (awardedTo) {
    assertTeamInMatch(match, awardedTo);
    return { ...score, awarded: true, decidedBy: 'regular', penaltiesHome: null, penaltiesAway: null, winnerTeamId: awardedTo };
  }
  const pick = (key) => (key in body ? body[key] : match[key]);
  const decision = finishResult(
    { knockout: match.knockout, homeTeamId: match.homeTeamId, awayTeamId: match.awayTeamId, ...score },
    {
      decidedBy: pick('decidedBy') ?? 'regular',
      penaltiesHome: pick('penaltiesHome') ?? undefined,
      penaltiesAway: pick('penaltiesAway') ?? undefined,
    },
  );
  return { ...score, ...decision, awarded: false };
}

// { home: {teamId, starters, bench}, away: {...} } with sorted ids.
function groupLineups(match, rows) {
  function group(teamId) {
    const players = rows.filter((r) => r.teamId === teamId);
    return {
      teamId,
      starters: players.filter((r) => r.role === 'starter').map((r) => r.userId).sort(),
      bench: players.filter((r) => r.role === 'bench').map((r) => r.userId).sort(),
    };
  }
  return { home: group(match.homeTeamId), away: group(match.awayTeamId) };
}

module.exports = {
  assertTeamInMatch, sortEvents, isSecondYellow, replayTimeline, computeScore, finishResult, correctedResult, groupLineups,
};

// Latest minute an event can have in this match.
// Normal time = 2 halves. Stoppage time allowance = a third of a half per half.
// Knockout matches can go to extra time: +2 thirds of a half (30 for 45), stoppage included.
// Example 45-min halves: league 90 + 30 = 120, knockout 90 + 30 + 30 = 150.
function maxMinute(match) {
  const half = match.halfDurationMinutes || 45;
  const third = Math.ceil(half / 3);
  const normal = 2 * half + 2 * third;
  return match.knockout ? normal + 2 * third : normal;
}
module.exports.maxMinute = maxMinute;
