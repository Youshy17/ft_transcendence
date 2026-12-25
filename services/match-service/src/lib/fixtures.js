'use strict';
const { Op } = require('sequelize');
const { sequelize } = require('./db');
const { Match, Lineup } = require('../models');
const { AppError } = require('./errors');
const { uuid, integer, object, parseDate } = require('../middleware/validate');
const store = require('./matchStore');
const competition = require('./competition');
const { makeEvent } = require('./events');
const { userIdsOf } = require('./matchRules');
const outbox = require('./outbox');
const { matchUpdated, broadcastAll } = require('../realtime/broadcast');

const FIXTURE_READY = 'competition.fixture_ready';
const FIXTURE_SCHEDULED = 'competition.fixture_scheduled';
const TOURNAMENT_CANCELLED = 'competition.tournament_cancelled';
const FIXTURE_TEAMS_CHANGED = 'competition.fixture_teams_changed';
const ROUTES = [FIXTURE_READY, FIXTURE_SCHEDULED, TOURNAMENT_CANCELLED, FIXTURE_TEAMS_CHANGED];

// Checks that a field is a full date with a time and a timezone.
function timestamp(value, field, nullable = false) {
  if (value == null && nullable) {
    return null;
  }
  const date = parseDate(value);
  if (!date || !value.includes('T')) {
    throw new Error(`Invalid ${field}`);
  }
  return date;
}

// Checks a fixture and turns it into the columns of a match.
function fixtureData(input) {
  const f = object(input);
  const data = {
    fixtureId: uuid(f.fixtureId ?? f.id, 'fixtureId'),
    tournamentId: uuid(f.tournamentId, 'tournamentId'),
    homeTeamId: uuid(f.homeTeamId, 'homeTeamId'),
    awayTeamId: uuid(f.awayTeamId, 'awayTeamId'),
    scheduledAt: timestamp(f.scheduledAt, 'scheduledAt', true),
    round: f.round == null ? null : integer(f.round, 'round', 0),
    knockout: f.knockout,
    halfDurationMinutes:
      f.halfDurationMinutes == null ? 45 : integer(f.halfDurationMinutes, 'halfDurationMinutes', 1, 45),
  };
  if (data.homeTeamId === data.awayTeamId || typeof data.knockout !== 'boolean') {
    throw new Error('Invalid fixture teams or knockout');
  }
  return data;
}

// Checks the content of a competition event before it is processed.
function validateCompetitionEvent(routingKey, input) {
  if (!ROUTES.includes(routingKey)) {
    throw new Error('Unsupported routing key');
  }
  const e = object(input);
  if (e.v !== 1) {
    throw new Error('Unsupported event version');
  }

  const common = {
    eventId: uuid(e.eventId, 'eventId'),
    v: 1,
    occurredAt: timestamp(e.occurredAt, 'occurredAt'),
    actorId: e.actorId == null ? null : uuid(e.actorId, 'actorId'),
    tournamentId: uuid(e.tournamentId, 'tournamentId'),
  };

  if (routingKey === FIXTURE_READY || routingKey === FIXTURE_TEAMS_CHANGED) {
    return { ...common, ...fixtureData(e) };
  }

  if (routingKey === FIXTURE_SCHEDULED) {
    if (!Object.hasOwn(e, 'scheduledAt')) {
      throw new Error('Missing scheduledAt');
    }
    return {
      ...common,
      fixtureId: uuid(e.fixtureId, 'fixtureId'),
      scheduledAt: timestamp(e.scheduledAt, 'scheduledAt', true),
    };
  }

  return common;
}

// Creates the match when its fixture has two teams.
async function onFixtureReady(event, transaction, out) {
  const { eventId, v, occurredAt, actorId, ...fixture } = event;
  const { match, created } = await store.createMatchFromFixture(fixture, transaction);
  if (created) {
    out.realtime.push(matchUpdated(store.publicMatch(match)));
  }
}

// Changes the date of a match, or ignores the event if the match does not exist yet.
async function onFixtureScheduled(event, transaction, out) {
  const match = await Match.findByPk(event.fixtureId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!match) {
    out.ignored = 'match_not_found';
    return;
  }
  if (match.tournamentId !== event.tournamentId) {
    throw new AppError(400, 'invalid_input', 'Fixture tournament mismatch.');
  }
  await match.update({ scheduledAt: event.scheduledAt }, { transaction });
  out.realtime.push(matchUpdated(store.publicMatch(match)));
}

// A corrected result changed who plays this knockout match. The correction route already swaps the teams
// of a match that exists; this covers a match created later from an older fixture_ready, or never created.
async function onFixtureTeamsChanged(event, transaction, out) {
  const { eventId, v, occurredAt, actorId, ...fixture } = event;
  const match = await Match.findByPk(fixture.fixtureId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!match) {
    await onFixtureReady(event, transaction, out);
    return;
  }
  if (match.tournamentId !== fixture.tournamentId) {
    throw new AppError(400, 'invalid_input', 'Fixture tournament mismatch.');
  }
  if (match.homeTeamId === fixture.homeTeamId && match.awayTeamId === fixture.awayTeamId) {
    return;
  }
  if (match.status !== 'scheduled') {
    out.ignored = `match_${match.status}`;
    return;
  }
  const teams = [fixture.homeTeamId, fixture.awayTeamId];
  await Lineup.destroy({ where: { matchId: match.id, teamId: { [Op.notIn]: teams } }, transaction });
  await match.update({ homeTeamId: fixture.homeTeamId, awayTeamId: fixture.awayTeamId }, { transaction });
  out.realtime.push(matchUpdated(store.publicMatch(match)));
}

// Cancels all the scheduled and live matches of a tournament.
async function onTournamentCancelled(event, transaction, out) {
  const matches = await Match.findAll({
    where: { tournamentId: event.tournamentId, status: { [Op.in]: ['scheduled', 'live'] } },
    order: [['id', 'ASC']],
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  for (const match of matches) {
    await match.update({ status: 'cancelled' }, { transaction });
    out.realtime.push(matchUpdated(store.publicMatch(match)));
    const players = await Lineup.findAll({ where: { matchId: match.id }, transaction });
    out.events.push(
      makeEvent('match.cancelled', event.actorId, userIdsOf(players), {
        matchId: match.id,
        tournamentId: match.tournamentId,
      }),
    );
  }
}

// Applies a competition event only once, then tells the browsers and the other services.
async function processCompetitionEvent(routingKey, event) {
  const out = { duplicate: false, ignored: null, events: [], realtime: [] };

  await sequelize.transaction(async (transaction) => {
    if (!(await store.markProcessed(event.eventId, transaction))) {
      out.duplicate = true;
      return;
    }
    await store.lockTournament(event.tournamentId, transaction);

    if (routingKey === FIXTURE_READY) {
      await onFixtureReady(event, transaction, out);
    } else if (routingKey === FIXTURE_SCHEDULED) {
      await onFixtureScheduled(event, transaction, out);
    } else if (routingKey === TOURNAMENT_CANCELLED) {
      await onTournamentCancelled(event, transaction, out);
    } else if (routingKey === FIXTURE_TEAMS_CHANGED) {
      await onFixtureTeamsChanged(event, transaction, out);
    } else {
      throw new AppError(400, 'invalid_input', 'Unknown event.');
    }
    await outbox.save(out.events, transaction);
  });

  broadcastAll(out.realtime);
  outbox.flush();
  return out;
}

// Creates a match from competition-service when its event was lost.
async function syncFixture(fixtureId) {
  if (await Match.findByPk(fixtureId)) {
    throw new AppError(409, 'match_already_exists', 'Match already exists.');
  }

  const raw = await competition.getFixture(fixtureId);
  if (raw && (raw.homeTeamId == null || raw.awayTeamId == null)) {
    throw new AppError(409, 'fixture_not_ready', 'Fixture does not have two teams.');
  }

  let fixture;
  try {
    fixture = fixtureData(raw);
    if (fixture.fixtureId !== fixtureId) {
      throw new Error('Fixture id mismatch');
    }
  } catch (_error) {
    throw new AppError(503, 'dependency_unavailable', 'Invalid fixture response from competition-service.');
  }
  if (raw.status === 'cancelled' || raw.status === 'finished') {
    throw new AppError(409, 'fixture_not_ready', 'Cannot recover a cancelled or finished fixture as scheduled.');
  }

  const match = await sequelize.transaction(async (transaction) => {
    await store.lockTournament(fixture.tournamentId, transaction);
    const { match: row, created } = await store.createMatchFromFixture(fixture, transaction);
    if (!created) {
      throw new AppError(409, 'match_already_exists', 'Match already exists.');
    }
    return row;
  });

  broadcastAll([matchUpdated(store.publicMatch(match))]);
  return match;
}

module.exports = { ROUTES, validateCompetitionEvent, processCompetitionEvent, syncFixture };
