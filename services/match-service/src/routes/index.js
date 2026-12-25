'use strict';
const { Router } = require('express');
const crypto = require('crypto');
const { Lineup, MatchEvent, OutboxMessage } = require('../models');
const store = require('../lib/matchStore');
const competition = require('../lib/competition');
const fixtures = require('../lib/fixtures');
const outbox = require('../lib/outbox');
const { AppError } = require('../lib/errors');
const { makeEvent, publishAll } = require('../lib/events');
const {
  assertTeamInMatch,
  sortEvents,
  isSecondYellow,
  replayTimeline,
  computeScore,
  finishResult,
  userIdsOf,
  groupLineups,
  maxMinute,
} = require('../lib/matchRules');
const { matchUpdated, matchRoomEvent, broadcastAll } = require('../realtime/broadcast');
const { requireAuth, optionalAuth, requireRole, assertCanOrganize, canOrganize } = require('../middleware/auth');
const {
  validateParams,
  validateMatchQuery,
  validateLineup,
  validateStart,
  validateGoal,
  validateCard,
  validateSubstitution,
  validateFinish,
} = require('../middleware/validate');

const router = Router();

// Builds a RabbitMQ event about a match, with the match id and the tournament id.
function matchEvent(routingKey, req, match, notify, data) {
  return makeEvent(routingKey, req.auth.payload.sub, notify, {
    matchId: match.id,
    tournamentId: match.tournamentId,
    ...data,
  });
}

// Returns the ids of the players named in a goal, a card or a substitution.
function playersOf(event) {
  return [event.playerId, event.assistPlayerId, event.playerInId].filter(Boolean);
}

// Finds the match of the request and checks that the user can organize it.
async function authorizeMatch(req) {
  const match = await store.findMatch(req.params.id);
  await assertCanOrganize(req.auth.payload, match.tournamentId);
  return match;
}

// Tells the browsers and RabbitMQ about a change, once it is saved in the database.
async function afterCommit(result) {
  broadcastAll(result.realtime);
  await publishAll(result.events);
}

// GET /ping: shows that the service is running.
router.get('/ping', (_req, res) => {
  res.json({ pong: true, service: process.env.SERVICE_NAME });
});

// POST /sync/:fixtureId: lets an admin create a match when its event was lost.
router.post(
  '/sync/:fixtureId',
  requireAuth,
  requireRole('admin'),
  validateParams('fixtureId'),
  async (req, res, next) => {
    try {
      const match = await fixtures.syncFixture(req.params.fixtureId);
      return res.status(201).json(store.publicMatch(match));
    } catch (error) {
      return next(error);
    }
  },
);

// GET /: returns the list of matches with filters and pages.
router.get('/', optionalAuth, validateMatchQuery, async (req, res, next) => {
  try {
    return res.json(await store.listMatches(req.validatedQuery));
  } catch (error) {
    return next(error);
  }
});

// GET /:id: returns one match, and tells a signed-in user if they can organize it.
router.get('/:id', optionalAuth, validateParams('id'), async (req, res, next) => {
  try {
    const match = store.publicMatch(await store.findMatch(req.params.id));
    if (req.auth) {
      match.canOrganize = await canOrganize(req.auth.payload, match.tournamentId);
    }
    return res.json(match);
  } catch (error) {
    return next(error);
  }
});

// GET /:id/events: returns the goals, cards and substitutions of a match.
router.get('/:id/events', optionalAuth, validateParams('id'), async (req, res, next) => {
  try {
    await store.findMatch(req.params.id);
    const events = await store.activeEvents(req.params.id);
    return res.json(events.map(store.publicEvent));
  } catch (error) {
    return next(error);
  }
});

// GET /:id/lineups: returns the starters and the bench of both teams.
router.get('/:id/lineups', optionalAuth, validateParams('id'), async (req, res, next) => {
  try {
    const match = await store.findMatch(req.params.id);
    const rows = await store.lineupRows(match.id);
    return res.json(groupLineups(match, rows));
  } catch (error) {
    return next(error);
  }
});

// PUT /:id/lineups/:teamId: replaces the lineup of one team before the match starts.
router.put(
  '/:id/lineups/:teamId',
  requireAuth,
  validateParams('id', 'teamId'),
  validateLineup,
  async (req, res, next) => {
    try {
      const { id, teamId } = req.params;
      const { starters, bench } = req.validated;
      const playerIds = [...starters, ...bench];

      const before = await authorizeMatch(req);
      assertTeamInMatch(before, teamId);
      const roster = await competition.getRoster(teamId, before.tournamentId);

      const result = await store.withLockedMatch(id, 'scheduled', async (match, transaction) => {
        if (match.tournamentId !== before.tournamentId) {
          throw new AppError(409, 'invalid_input', 'Match changed during the request.');
        }

        const notInRoster = playerIds.filter((playerId) => {
          return !roster.includes(playerId);
        });
        if (notInRoster.length) {
          throw new AppError(422, 'player_not_in_team', 'Players are not in this team roster.', {
            playerIds: notInRoster,
          });
        }

        const rows = await store.lineupRows(id, transaction);
        const inOtherTeam = rows.filter((row) => {
          return row.teamId !== teamId && playerIds.includes(row.userId);
        });
        if (inOtherTeam.length) {
          throw new AppError(422, 'player_not_in_team', 'Players already belong to the other lineup.', {
            playerIds: userIdsOf(inOtherTeam),
          });
        }

        const starterRows = starters.map((userId) => {
          return { matchId: id, teamId, userId, role: 'starter' };
        });
        const benchRows = bench.map((userId) => {
          return { matchId: id, teamId, userId, role: 'bench' };
        });
        await Lineup.destroy({ where: { matchId: id, teamId }, transaction });
        await Lineup.bulkCreate([...starterRows, ...benchRows], { transaction, validate: true });

        const lineup = { teamId, starters, bench };
        return {
          data: lineup,
          realtime: [matchRoomEvent('match:lineup_updated', id, { matchId: id, ...lineup })],
          events: [matchEvent('match.lineup_set', req, match, playerIds, lineup)],
        };
      });

      await afterCommit(result);
      return res.json(result.data);
    } catch (error) {
      return next(error);
    }
  },
);

// POST /:id/start: starts a scheduled match when both teams have starters.
router.post('/:id/start', requireAuth, validateParams('id'), validateStart, async (req, res, next) => {
  try {
    await authorizeMatch(req);
    const result = await store.withLockedMatch(req.params.id, 'scheduled', async (match, transaction) => {
      const rows = await store.lineupRows(match.id, transaction);
      const lineups = groupLineups(match, rows);

      const teamsWithoutStarters = [lineups.home, lineups.away].filter((team) => {
        return team.starters.length === 0;
      });
      if (teamsWithoutStarters.length) {
        const teamIds = teamsWithoutStarters.map((team) => {
          return team.teamId;
        });
        throw new AppError(409, 'lineup_missing', 'Both teams need starters.', { teamIds });
      }

      await match.update({ status: 'live', startedAt: new Date(), startedById: req.auth.payload.sub }, { transaction });

      const data = store.publicMatch(match);
      return {
        data,
        realtime: [matchUpdated(data)],
        events: [
          matchEvent('match.started', req, match, userIdsOf(rows), {
            homeTeamId: match.homeTeamId,
            awayTeamId: match.awayTeamId,
            startedAt: match.startedAt,
            lineups,
            homeScore: match.homeScore,
            awayScore: match.awayScore,
            winnerTeamId: match.winnerTeamId,
            decidedBy: match.decidedBy,
          }),
        ],
      };
    });

    await afterCommit(result);
    return res.json(result.data);
  } catch (error) {
    return next(error);
  }
});

// Adds a goal, a card or a substitution to a live match, after checking that it is possible.
async function addMatchEvent(req, kind) {
  const body = req.validated;
  await authorizeMatch(req);

  return store.withLockedMatch(req.params.id, 'live', async (match, transaction) => {
    assertTeamInMatch(match, body.teamId);
    if (body.minute > maxMinute(match)) {
      throw new AppError(422, 'invalid_minute', `Minute must be between 0 and ${maxMinute(match)} for this match.`);
    }
    const rows = await store.lineupRows(match.id, transaction);
    const history = await store.activeEvents(match.id, transaction);

    const newEvent = {
      id: crypto.randomUUID(),
      matchId: match.id,
      type: kind,
      teamId: body.teamId,
      minute: body.minute,
      playerId: kind === 'substitution' ? body.playerOutId : body.playerId,
      assistPlayerId: body.assistPlayerId ?? null,
      ownGoal: body.ownGoal ?? false,
      card: body.card ?? null,
      playerInId: body.playerInId ?? null,
      createdById: req.auth.payload.sub,
      createdAt: new Date(),
    };

    replayTimeline(match, rows, sortEvents([...history, newEvent]));

    const sentOff = kind === 'card' && (body.card === 'red' || isSecondYellow(history, newEvent));

    const saved = await MatchEvent.create(newEvent, { transaction });
    if (kind === 'goal') {
      await match.update(computeScore(match, [...history, saved]), { transaction });
    }

    const realtime = [
      matchRoomEvent('match:event_added', match.id, { matchId: match.id, event: store.publicEvent(saved), sentOff }),
    ];
    if (kind === 'goal') {
      realtime.push(matchUpdated(store.publicMatch(match)));
    }

    let routingKey;
    let details;
    if (kind === 'goal') {
      routingKey = 'match.goal_scored';
      details = { playerId: body.playerId, assistPlayerId: newEvent.assistPlayerId, ownGoal: newEvent.ownGoal };
    } else if (kind === 'card') {
      routingKey = 'match.card_given';
      details = { playerId: body.playerId, card: body.card, sentOff, secondYellow: sentOff && body.card === 'yellow' };
    } else {
      routingKey = 'match.substitution';
      details = { playerOutId: body.playerOutId, playerInId: body.playerInId };
    }

    return {
      data: { ...store.publicEvent(saved), sentOff },
      realtime,
      events: [
        matchEvent(routingKey, req, match, playersOf(newEvent), {
          matchEventId: saved.id,
          teamId: body.teamId,
          minute: body.minute,
          ...details,
        }),
      ],
    };
  });
}

// POST /:id/goals: adds a goal and updates the score.
router.post('/:id/goals', requireAuth, validateParams('id'), validateGoal, async (req, res, next) => {
  try {
    const result = await addMatchEvent(req, 'goal');
    await afterCommit(result);
    return res.status(201).json(result.data);
  } catch (error) {
    return next(error);
  }
});

// POST /:id/cards: adds a yellow or a red card.
router.post('/:id/cards', requireAuth, validateParams('id'), validateCard, async (req, res, next) => {
  try {
    const result = await addMatchEvent(req, 'card');
    await afterCommit(result);
    return res.status(201).json(result.data);
  } catch (error) {
    return next(error);
  }
});

// POST /:id/substitutions: replaces a player with one from the bench.
router.post('/:id/substitutions', requireAuth, validateParams('id'), validateSubstitution, async (req, res, next) => {
  try {
    const result = await addMatchEvent(req, 'substitution');
    await afterCommit(result);
    return res.status(201).json(result.data);
  } catch (error) {
    return next(error);
  }
});

// DELETE /:id/events/:eventId: undoes an event of a live match and updates the score.
router.delete('/:id/events/:eventId', requireAuth, validateParams('id', 'eventId'), async (req, res, next) => {
  try {
    await authorizeMatch(req);
    const { eventId } = req.params;

    const result = await store.withLockedMatch(req.params.id, 'live', async (match, transaction) => {
      const history = await store.activeEvents(match.id, transaction);
      const target = history.find((e) => {
        return e.id === eventId;
      });
      if (!target) {
        throw new AppError(404, 'event_not_found', 'Active match event not found.');
      }

      const remaining = history.filter((e) => {
        return e.id !== eventId;
      });
      try {
        replayTimeline(match, await store.lineupRows(match.id, transaction), remaining);
      } catch (error) {
        if (error instanceof AppError) {
          throw new AppError(409, 'event_has_dependents', 'Undo dependent later events first.', {
            eventId,
            cause: error.code,
          });
        }
        throw error;
      }

      await target.update({ deletedAt: new Date(), deletedById: req.auth.payload.sub }, { transaction });
      await match.update(computeScore(match, remaining), { transaction });

      const data = store.publicMatch(match);
      return {
        data: { matchEventId: eventId, match: data },
        realtime: [matchRoomEvent('match:event_removed', match.id, { matchId: match.id, eventId }), matchUpdated(data)],
        events: [
          matchEvent('match.event_deleted', req, match, playersOf(target), {
            matchEventId: eventId,
            type: target.type,
          }),
        ],
      };
    });

    await afterCommit(result);
    return res.json(result.data);
  } catch (error) {
    return next(error);
  }
});

// POST /:id/finish: ends a live match, decides the winner and saves the match.finished event.
router.post('/:id/finish', requireAuth, validateParams('id'), validateFinish, async (req, res, next) => {
  try {
    await authorizeMatch(req);
    const result = await store.withLockedMatch(req.params.id, 'live', async (match, transaction) => {
      const rows = await store.lineupRows(match.id, transaction);
      const history = await store.activeEvents(match.id, transaction);

      const score = computeScore(match, history);
      const decision = finishResult({ ...store.publicMatch(match), ...score }, req.validated);

      await match.update(
        {
          ...score,
          ...decision,
          status: 'finished',
          finishedAt: new Date(),
          finishedById: req.auth.payload.sub,
        },
        { transaction },
      );

      const finished = matchEvent('match.finished', req, match, userIdsOf(rows), {
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        ...score,
        ...decision,
        finishedAt: match.finishedAt,
      });
      await OutboxMessage.create(
        {
          id: finished.payload.eventId,
          routingKey: finished.routingKey,
          payload: finished.payload,
        },
        { transaction },
      );

      const data = store.publicMatch(match);
      return {
        data,
        realtime: [matchUpdated(data)],
        events: [],
      };
    });

    await afterCommit(result);
    outbox.flush(req.log);
    return res.json(result.data);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
