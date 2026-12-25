'use strict';
const { AppError } = require('./errors');

// Builds the 422 error used when a football rule is broken.
function ruleError(code, message, details = {}) {
  return new AppError(422, code, message, details);
}

// Refuses a team that does not play in this match.
function assertTeamInMatch(match, teamId) {
  if (teamId !== match.homeTeamId && teamId !== match.awayTeamId) {
    throw ruleError('team_not_in_match', 'Team is not in this match.', { teamId });
  }
}

// Returns the opponent of a team.
function otherTeam(match, teamId) {
  return teamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
}

// Sorts the events by minute, then by creation date, then by id.
function sortEvents(events) {
  return [...events].sort((a, b) => {
    if (a.minute !== b.minute) {
      return a.minute - b.minute;
    }
    const timeDiff = new Date(a.createdAt) - new Date(b.createdAt);
    if (timeDiff !== 0) {
      return timeDiff;
    }
    return a.id.localeCompare(b.id);
  });
}

// Replays all the events from the lineups and refuses the first one that is impossible.
function replayTimeline(match, lineupRows, events) {
  const teamOf = new Map();
  const onPitch = new Set();
  const bench = new Set();
  const used = new Set();
  const yellows = new Map();

  for (const row of lineupRows) {
    teamOf.set(row.userId, row.teamId);
    if (row.role === 'starter') {
      onPitch.add(row.userId);
      used.add(row.userId);
    } else {
      bench.add(row.userId);
    }
  }

  // Refuses a player who is not on the pitch for this team.
  function assertOnPitch(playerId, teamId) {
    if (!onPitch.has(playerId) || teamOf.get(playerId) !== teamId) {
      throw ruleError('player_not_on_pitch', 'This player is not on the pitch for this team.', { playerId });
    }
  }

  for (const e of events) {
    if (e.deletedAt) {
      continue;
    }
    assertTeamInMatch(match, e.teamId);

    if (e.type === 'goal') {
      const scorerTeam = e.ownGoal ? otherTeam(match, e.teamId) : e.teamId;
      assertOnPitch(e.playerId, scorerTeam);

      if (e.assistPlayerId) {
        const badAssist =
          e.ownGoal ||
          e.assistPlayerId === e.playerId ||
          teamOf.get(e.assistPlayerId) !== e.teamId ||
          !onPitch.has(e.assistPlayerId);
        if (badAssist) {
          throw ruleError('invalid_assist', 'Invalid assister.', { playerId: e.assistPlayerId });
        }
      }
    }

    if (e.type === 'card') {
      assertOnPitch(e.playerId, e.teamId);
      if (e.card === 'yellow') {
        yellows.set(e.playerId, (yellows.get(e.playerId) || 0) + 1);
      }
      if (e.card === 'red' || yellows.get(e.playerId) >= 2) {
        onPitch.delete(e.playerId);
      }
    }

    if (e.type === 'substitution') {
      assertOnPitch(e.playerId, e.teamId);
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

// Tells if this yellow card is the second one of the player.
function isSecondYellow(events, card) {
  if (card.type !== 'card' || card.card !== 'yellow') {
    return false;
  }
  return events.some((e) => {
    return !e.deletedAt && e.type === 'card' && e.card === 'yellow' && e.playerId === card.playerId;
  });
}

// Counts the goals of each team.
function computeScore(match, events) {
  const goals = events.filter((e) => {
    return e.type === 'goal' && !e.deletedAt;
  });
  const homeGoals = goals.filter((e) => {
    return e.teamId === match.homeTeamId;
  });
  const awayGoals = goals.filter((e) => {
    return e.teamId === match.awayTeamId;
  });
  return { homeScore: homeGoals.length, awayScore: awayGoals.length };
}

// Checks the penalties and decides the winner of a finished match.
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

  if (match.knockout && tied) {
    const validScores =
      Number.isInteger(penaltiesHome) && Number.isInteger(penaltiesAway) && penaltiesHome >= 0 && penaltiesAway >= 0;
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
  if (match.homeScore > match.awayScore) {
    winnerTeamId = match.homeTeamId;
  }
  if (match.awayScore > match.homeScore) {
    winnerTeamId = match.awayTeamId;
  }

  return {
    decidedBy: match.knockout ? decidedBy : 'regular',
    penaltiesHome: null,
    penaltiesAway: null,
    winnerTeamId,
  };
}

// Decides the result of a finished match after a correction. score is its goals counted again, and body
// the result fields that were sent; a field that was not sent keeps the match's value. An award gives the
// win to that team whatever the score; otherwise the finish rules apply again.
function correctedResult(match, score, body) {
  let awardedTo = null;
  if ('awardedTo' in body) {
    awardedTo = body.awardedTo;
  } else if (match.awarded) {
    awardedTo = match.winnerTeamId;
  }
  if (awardedTo) {
    assertTeamInMatch(match, awardedTo);
    return { ...score, awarded: true, decidedBy: 'regular', penaltiesHome: null, penaltiesAway: null, winnerTeamId: awardedTo };
  }

  const pick = (key) => {
    return key in body ? body[key] : match[key];
  };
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

// Returns the user ids of a list of lineup rows.
function userIdsOf(rows) {
  return rows.map((row) => {
    return row.userId;
  });
}

// Groups the lineup rows into a home team and an away team.
function groupLineups(match, rows) {
  // Returns the starters and the bench of one team.
  function group(teamId) {
    const players = rows.filter((row) => {
      return row.teamId === teamId;
    });
    const starters = players.filter((player) => {
      return player.role === 'starter';
    });
    const bench = players.filter((player) => {
      return player.role === 'bench';
    });
    return {
      teamId,
      starters: userIdsOf(starters).sort(),
      bench: userIdsOf(bench).sort(),
    };
  }
  return { home: group(match.homeTeamId), away: group(match.awayTeamId) };
}

// Returns the last minute allowed for an event, with stoppage time, and extra time for a knockout match.
function maxMinute(match) {
  const half = match.halfDurationMinutes || 45;
  const third = Math.ceil(half / 3);
  const normal = 2 * half + 2 * third;
  return match.knockout ? normal + 2 * third : normal;
}

module.exports = {
  assertTeamInMatch,
  sortEvents,
  isSecondYellow,
  replayTimeline,
  computeScore,
  finishResult,
  correctedResult,
  userIdsOf,
  groupLineups,
  maxMinute,
};
