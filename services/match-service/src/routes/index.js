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
const { assertTeamInMatch, sortEvents, isSecondYellow, replayTimeline, computeScore, finishResult, groupLineups, maxMinute } = require('../lib/matchRules');
const { matchUpdated, matchRoomEvent, broadcastAll } = require('../realtime/broadcast');
const { requireAuth, optionalAuth, requireRole, assertCanOrganize, canOrganize } = require('../middleware/auth');
const {
  validateParams, validateMatchQuery,
  validateLineup, validateStart, validateGoal, validateCard, validateSubstitution, validateFinish,
} = require('../middleware/validate');

const router = Router();

// ---------- helpers ----------

// Builds a match.* RabbitMQ event with matchId + tournamentId always included.
function matchEvent(routingKey, req, match, notify, data) {
  return makeEvent(routingKey, req.auth.payload.sub, notify, {
    matchId: match.id,
    tournamentId: match.tournamentId,
    ...data,
  });
}

// Players named in a goal/card/substitution, so notification-service can tell them.
function playersOf(event) {
  return [event.playerId, event.assistPlayerId, event.playerInId].filter(Boolean);
}

// Permission for every organizer write: load the match, then ask "may this user run
// matches of THIS tournament?" (admin, or moderator per competition-service).
// Done BEFORE the transaction so the HTTP call never holds the row lock.
// (tournamentId never changes after a match is created.)
async function authorizeMatch(req) {
  const match = await store.findMatch(req.params.id);
  await assertCanOrganize(req.auth.payload, match.tournamentId);
  return match;
}

// After the transaction committed: push to browsers, then publish to RabbitMQ.
async function afterCommit(result) {
  broadcastAll(result.realtime);
  await publishAll(result.events);
}

router.get('/ping', (_req, res) => {
  res.json({ pong: true, service: process.env.SERVICE_NAME });
});

// ======================================================================
// Admin
// ======================================================================

// POST <ROUTE_PREFIX>/sync/:fixtureId  (admin only)
router.post('/sync/:fixtureId', requireAuth, requireRole('admin'), validateParams('fixtureId'), async (req, res, next) => {
  try {
    const match = await fixtures.syncFixture(req.params.fixtureId);
    return res.status(201).json(store.publicMatch(match));
  } catch (error) {
    return next(error);
  }
});

// ======================================================================
// Reads (anyone, token optional)
// ======================================================================

// GET <ROUTE_PREFIX>/?tournamentId&teamId&status&from&to&sort&order&page&limit
router.get('/', optionalAuth, validateMatchQuery, async (req, res, next) => {
  try {
    return res.json(await store.listMatches(req.validatedQuery));
  } catch (error) {
    return next(error);
  }
});

// GET <ROUTE_PREFIX>/:id
router.get('/:id', optionalAuth, validateParams('id'), async (req, res, next) => {
  try {
    const match = store.publicMatch(await store.findMatch(req.params.id));
    // Tells the frontend whether to show the organizer console. Only when a token is sent.
    if (req.auth) match.canOrganize = await canOrganize(req.auth.payload, match.tournamentId);
    return res.json(match);
  } catch (error) {
    return next(error);
  }
});

// GET <ROUTE_PREFIX>/:id/events
router.get('/:id/events', optionalAuth, validateParams('id'), async (req, res, next) => {
  try {
    await store.findMatch(req.params.id); // 404 for an unknown match, [] for a match with no events
    const events = await store.activeEvents(req.params.id);
    return res.json(events.map(store.publicEvent));
  } catch (error) {
    return next(error);
  }
});

// GET <ROUTE_PREFIX>/:id/lineups
router.get('/:id/lineups', optionalAuth, validateParams('id'), async (req, res, next) => {
  try {
    const match = await store.findMatch(req.params.id);
    const rows = await store.lineupRows(match.id);
    return res.json(groupLineups(match, rows));
  } catch (error) {
    return next(error);
  }
});

// ======================================================================
// Organizer writes (admin, or moderator of the match's tournament)
// ======================================================================

// PUT <ROUTE_PREFIX>/:id/lineups/:teamId   body {starters, bench}
router.put('/:id/lineups/:teamId', requireAuth, validateParams('id', 'teamId'), validateLineup, async (req, res, next) => {
  try {
    const { id, teamId } = req.params;
    const { starters, bench } = req.validated;
    const playerIds = [...starters, ...bench];

    // The roster is an HTTP call: do it BEFORE taking the row lock.
    const before = await authorizeMatch(req);
    assertTeamInMatch(before, teamId);
    const roster = await competition.getRoster(teamId, before.tournamentId);

    const result = await store.withLockedMatch(id, 'scheduled', async (match, transaction) => {
      if (match.tournamentId !== before.tournamentId) {
        throw new AppError(409, 'invalid_input', 'Match changed during the request.');
      }

      const notInRoster = playerIds.filter((p) => !roster.includes(p));
      if (notInRoster.length) {
        throw new AppError(422, 'player_not_in_team', 'Players are not in this team roster.', { playerIds: notInRoster });
      }

      // A player cannot be in both teams' lineups.
      const rows = await store.lineupRows(id, transaction);
      const inOtherTeam = rows.filter((r) => r.teamId !== teamId && playerIds.includes(r.userId)).map((r) => r.userId);
      if (inOtherTeam.length) {
        throw new AppError(422, 'player_not_in_team', 'Players already belong to the other lineup.', { playerIds: inOtherTeam });
      }

      // Replace this team's lineup.
      await Lineup.destroy({ where: { matchId: id, teamId }, transaction });
      const newRows = [
        ...starters.map((userId) => ({ matchId: id, teamId, userId, role: 'starter' })),
        ...bench.map((userId) => ({ matchId: id, teamId, userId, role: 'bench' })),
      ];
      await Lineup.bulkCreate(newRows, { transaction, validate: true });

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
});

// POST <ROUTE_PREFIX>/:id/start   scheduled -> live
router.post('/:id/start', requireAuth, validateParams('id'), validateStart, async (req, res, next) => {
  try {
    await authorizeMatch(req);
    const result = await store.withLockedMatch(req.params.id, 'scheduled', async (match, transaction) => {
      const rows = await store.lineupRows(match.id, transaction);
      const lineups = groupLineups(match, rows);

      const teamsWithoutStarters = [lineups.home, lineups.away].filter((t) => t.starters.length === 0).map((t) => t.teamId);
      if (teamsWithoutStarters.length) {
        throw new AppError(409, 'lineup_missing', 'Both teams need starters.', { teamIds: teamsWithoutStarters });
      }

      await match.update({ status: 'live', startedAt: new Date(), startedById: req.auth.payload.sub }, { transaction });

      const data = store.publicMatch(match);
      return {
        data,
        realtime: [matchUpdated(data)],
        events: [matchEvent('match.started', req, match, rows.map((r) => r.userId), {
          homeTeamId: match.homeTeamId,
          awayTeamId: match.awayTeamId,
          startedAt: match.startedAt,
          lineups,
          homeScore: match.homeScore,
          awayScore: match.awayScore,
          winnerTeamId: match.winnerTeamId,
          decidedBy: match.decidedBy,
        })],
      };
    });

    await afterCommit(result);
    return res.json(result.data);
  } catch (error) {
    return next(error);
  }
});

// Shared by goals, cards and substitutions: they are all "add one event to a live match".
// kind = 'goal' | 'card' | 'substitution'; body = req.validated.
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
      // For a substitution, playerId stores the player going OFF.
      playerId: kind === 'substitution' ? body.playerOutId : body.playerId,
      assistPlayerId: body.assistPlayerId ?? null,
      ownGoal: body.ownGoal ?? false,
      card: body.card ?? null,
      playerInId: body.playerInId ?? null,
      createdById: req.auth.payload.sub,
      createdAt: new Date(),
    };

    // Replay history + the new event in minute order: throws 422 if anything becomes impossible.
    replayTimeline(match, rows, sortEvents([...history, newEvent]));

    // Two yellows = sent off. The row stays a yellow card; replayTimeline already
    // removes the player from the pitch, so their later events are rejected.
    const sentOff = kind === 'card' && (body.card === 'red' || isSecondYellow(history, newEvent));

    const saved = await MatchEvent.create(newEvent, { transaction });
    if (kind === 'goal') await match.update(computeScore(match, [...history, saved]), { transaction });

    const realtime = [matchRoomEvent('match:event_added', match.id, { matchId: match.id, event: store.publicEvent(saved), sentOff })];
    if (kind === 'goal') realtime.push(matchUpdated(store.publicMatch(match)));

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
      events: [matchEvent(routingKey, req, match, playersOf(newEvent), {
        matchEventId: saved.id,
        teamId: body.teamId,
        minute: body.minute,
        ...details,
      })],
    };
  });
}

// POST <ROUTE_PREFIX>/:id/goals   body {teamId, playerId, assistPlayerId?, minute, ownGoal?}
router.post('/:id/goals', requireAuth, validateParams('id'), validateGoal, async (req, res, next) => {
  try {
    const result = await addMatchEvent(req, 'goal');
    await afterCommit(result);
    return res.status(201).json(result.data);
  } catch (error) {
    return next(error);
  }
});

// POST <ROUTE_PREFIX>/:id/cards   body {teamId, playerId, card, minute}
router.post('/:id/cards', requireAuth, validateParams('id'), validateCard, async (req, res, next) => {
  try {
    const result = await addMatchEvent(req, 'card');
    await afterCommit(result);
    return res.status(201).json(result.data);
  } catch (error) {
    return next(error);
  }
});

// POST <ROUTE_PREFIX>/:id/substitutions   body {teamId, playerOutId, playerInId, minute}
router.post('/:id/substitutions', requireAuth, validateParams('id'), validateSubstitution, async (req, res, next) => {
  try {
    const result = await addMatchEvent(req, 'substitution');
    await afterCommit(result);
    return res.status(201).json(result.data);
  } catch (error) {
    return next(error);
  }
});

// DELETE <ROUTE_PREFIX>/:id/events/:eventId   undo a mistake while live
router.delete('/:id/events/:eventId', requireAuth, validateParams('id', 'eventId'), async (req, res, next) => {
  try {
    await authorizeMatch(req);
    const { eventId } = req.params;

    const result = await store.withLockedMatch(req.params.id, 'live', async (match, transaction) => {
      const history = await store.activeEvents(match.id, transaction);
      const target = history.find((e) => e.id === eventId);
      if (!target) throw new AppError(404, 'event_not_found', 'Active match event not found.');

      // Removing e.g. a substitution can make a later goal by the sub impossible.
      // In that case the organizer must undo the later event first.
      const remaining = history.filter((e) => e.id !== eventId);
      try {
        replayTimeline(match, await store.lineupRows(match.id, transaction), remaining);
      } catch (error) {
        if (error instanceof AppError) {
          throw new AppError(409, 'event_has_dependents', 'Undo dependent later events first.', { eventId, cause: error.code });
        }
        throw error;
      }

      // Soft delete: keep the row, mark who removed it.
      await target.update({ deletedAt: new Date(), deletedById: req.auth.payload.sub }, { transaction });
      await match.update(computeScore(match, remaining), { transaction });

      const data = store.publicMatch(match);
      return {
        data: { matchEventId: eventId, match: data },
        realtime: [
          matchRoomEvent('match:event_removed', match.id, { matchId: match.id, eventId }),
          matchUpdated(data),
        ],
        events: [matchEvent('match.event_deleted', req, match, playersOf(target), { matchEventId: eventId, type: target.type })],
      };
    });

    await afterCommit(result);
    return res.json(result.data);
  } catch (error) {
    return next(error);
  }
});

// POST <ROUTE_PREFIX>/:id/finish   body {decidedBy?, penaltiesHome?, penaltiesAway?}   live -> finished
router.post('/:id/finish', requireAuth, validateParams('id'), validateFinish, async (req, res, next) => {
  try {
    await authorizeMatch(req);
    const result = await store.withLockedMatch(req.params.id, 'live', async (match, transaction) => {
      const rows = await store.lineupRows(match.id, transaction);
      const history = await store.activeEvents(match.id, transaction);

      // Recompute the score from the timeline, then decide the winner.
      const score = computeScore(match, history);
      const decision = finishResult({ ...store.publicMatch(match), ...score }, req.validated);

      await match.update({
        ...score,
        ...decision,
        status: 'finished',
        finishedAt: new Date(),
        finishedById: req.auth.payload.sub,
      }, { transaction });

      // match.finished must never be lost (standings depend on it): save it in the outbox
      // in THIS transaction. Either the match is finished AND the message is saved, or neither.
      const finished = matchEvent('match.finished', req, match, rows.map((r) => r.userId), {
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        ...score,
        ...decision,
        finishedAt: match.finishedAt,
      });
      await OutboxMessage.create({
        id: finished.payload.eventId,
        routingKey: finished.routingKey,
        payload: finished.payload,
      }, { transaction });

      const data = store.publicMatch(match);
      return {
        data,
        realtime: [matchUpdated(data)],
        events: [], // published by the outbox, not here
      };
    });

    await afterCommit(result);
    outbox.flush(req.log); // try now; the timer retries if RabbitMQ is down (no await: never an HTTP error)
    return res.json(result.data);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
