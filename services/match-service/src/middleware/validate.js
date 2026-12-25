'use strict';
const { invalid } = require('../lib/errors');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_FORMAT =
  /^(\d{4})-(\d{2})-(\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/;
const STATUSES = ['scheduled', 'live', 'finished', 'cancelled'];
const SORTS = ['scheduledAt', 'startedAt'];
const LIST_FILTERS = ['tournamentId', 'teamId', 'status', 'from', 'to', 'sort', 'order', 'page', 'limit'];
const DECISIONS = ['regular', 'extra_time', 'penalties'];

// Tells if a value is a UUID.
function isUUID(value) {
  return typeof value === 'string' && UUID.test(value);
}

// Checks that a field is a UUID and returns it in lowercase.
function uuid(value, field) {
  if (!isUUID(value)) {
    throw invalid({ [field]: 'Expected a UUID' });
  }
  return value.toLowerCase();
}

// Checks that a field is a whole number between min and max.
function integer(value, field, min, max = 2147483647) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw invalid({ [field]: `Expected integer ${min}–${max}` });
  }
  return value;
}

// Checks that a field is a list of different UUIDs with at least min elements.
function uuidArray(value, field, min = 0) {
  if (!Array.isArray(value) || value.length < min) {
    throw invalid({ [field]: 'Expected a UUID array' });
  }
  const ids = value.map((v) => {
    return uuid(v, field);
  });
  if (new Set(ids).size !== ids.length) {
    throw invalid({ [field]: 'Duplicate IDs' });
  }
  return ids;
}

// Checks that a value is a JSON object.
function object(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw invalid({ body: 'Expected a JSON object' });
  }
  return value;
}

// Refuses a body that contains a field we do not expect.
function rejectUnknownFields(body, allowed) {
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) {
      throw invalid({ [key]: 'Unknown field' });
    }
  }
}

// Turns a date, or a full timestamp with a timezone, into a Date, or returns null if it is not valid.
function parseDate(value, endOfDay = false) {
  if (typeof value !== 'string') {
    return null;
  }
  const m = DATE_FORMAT.exec(value);
  if (!m) {
    return null;
  }

  const day = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00.000Z`);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value.slice(0, 10)) {
    return null;
  }

  let result;
  if (value.length === 10) {
    result = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`);
  } else {
    result = new Date(value);
  }
  return Number.isFinite(result.getTime()) ? result : null;
}

// Turns a check function into an Express middleware that sends its errors to the error handler.
function middleware(fn) {
  return (req, _res, next) => {
    try {
      fn(req);
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

// Checks that the given URL parameters are UUIDs and puts them in lowercase.
function validateParams(...names) {
  return middleware((req) => {
    for (const name of names) {
      req.params[name] = uuid(req.params[name], name);
    }
  });
}

// Checks the filters, the sort order and the page of the match list.
const validateMatchQuery = middleware((req) => {
  const q = req.query;
  const fields = {};
  const result = { page: 1, limit: 20, sort: 'scheduledAt', order: 'ASC' };

  for (const key of Object.keys(q)) {
    if (!LIST_FILTERS.includes(key)) {
      fields[key] = 'Unknown filter';
    }
  }

  for (const key of ['tournamentId', 'teamId']) {
    if (q[key] === undefined) {
      continue;
    }
    if (!isUUID(q[key])) {
      fields[key] = 'Expected a UUID';
    } else {
      result[key] = q[key].toLowerCase();
    }
  }

  if (q.status !== undefined) {
    if (!STATUSES.includes(q.status)) {
      fields.status = 'Expected scheduled, live, finished or cancelled';
    } else {
      result.status = q.status;
    }
  }

  if (q.sort !== undefined) {
    if (!SORTS.includes(q.sort)) {
      fields.sort = 'Expected scheduledAt or startedAt';
    } else {
      result.sort = q.sort;
    }
  }

  if (q.order !== undefined) {
    const order = typeof q.order === 'string' ? q.order.toUpperCase() : '';
    if (!['ASC', 'DESC'].includes(order)) {
      fields.order = 'Expected asc or desc';
    } else {
      result.order = order;
    }
  }

  for (const key of ['from', 'to']) {
    if (q[key] === undefined) {
      continue;
    }
    const date = parseDate(q[key], key === 'to');
    if (!date) {
      fields[key] = 'Expected a valid ISO date or timestamp with timezone';
    } else {
      result[key] = date;
    }
  }
  if (result.from && result.to && result.from > result.to) {
    fields.to = 'Must be on or after from';
  }

  for (const key of ['page', 'limit']) {
    if (q[key] === undefined) {
      continue;
    }
    const n = typeof q[key] === 'string' && /^\d+$/.test(q[key]) ? Number(q[key]) : NaN;
    const tooBig = key === 'limit' && n > 50;
    if (!Number.isSafeInteger(n) || n < 1 || tooBig) {
      fields[key] = key === 'limit' ? 'Expected integer 1–50' : 'Expected a positive integer';
    } else {
      result[key] = n;
    }
  }
  if (!Number.isSafeInteger((result.page - 1) * result.limit)) {
    fields.page = 'Pagination offset is too large';
  }

  if (Object.keys(fields).length) {
    throw invalid(fields);
  }
  req.validatedQuery = result;
});

// Checks the starters and the bench, and that no player is in both.
const validateLineup = middleware((req) => {
  const b = object(req.body);
  rejectUnknownFields(b, ['starters', 'bench']);
  const starters = uuidArray(b.starters, 'starters', 1);
  const bench = uuidArray(b.bench, 'bench');
  const inBothLists = starters.some((id) => {
    return bench.includes(id);
  });
  if (inBothLists) {
    throw invalid({ bench: 'A player cannot be starter and bench' });
  }
  req.validated = { starters, bench };
});

// Checks that the body is empty when a match is started.
const validateStart = middleware((req) => {
  const b = object(req.body === undefined ? {} : req.body);
  rejectUnknownFields(b, []);
  req.validated = {};
});

// Checks the team, the minute, the scorer, the assist and the own goal flag of a goal.
const validateGoal = middleware((req) => {
  const b = object(req.body);
  rejectUnknownFields(b, ['teamId', 'playerId', 'assistPlayerId', 'minute', 'ownGoal']);
  const result = {
    teamId: uuid(b.teamId, 'teamId'),
    minute: integer(b.minute, 'minute', 0, 150),
    playerId: uuid(b.playerId, 'playerId'),
  };
  if (b.ownGoal !== undefined && typeof b.ownGoal !== 'boolean') {
    throw invalid({ ownGoal: 'Expected boolean' });
  }
  result.ownGoal = b.ownGoal ?? false;
  result.assistPlayerId = b.assistPlayerId == null ? null : uuid(b.assistPlayerId, 'assistPlayerId');
  req.validated = result;
});

// Checks the team, the minute, the player and the color of a card.
const validateCard = middleware((req) => {
  const b = object(req.body);
  rejectUnknownFields(b, ['teamId', 'playerId', 'card', 'minute']);
  const result = {
    teamId: uuid(b.teamId, 'teamId'),
    minute: integer(b.minute, 'minute', 0, 150),
    playerId: uuid(b.playerId, 'playerId'),
  };
  if (!['yellow', 'red'].includes(b.card)) {
    throw invalid({ card: 'Expected yellow or red' });
  }
  result.card = b.card;
  req.validated = result;
});

// Checks the team, the minute and the two different players of a substitution.
const validateSubstitution = middleware((req) => {
  const b = object(req.body);
  rejectUnknownFields(b, ['teamId', 'playerOutId', 'playerInId', 'minute']);
  const result = {
    teamId: uuid(b.teamId, 'teamId'),
    minute: integer(b.minute, 'minute', 0, 150),
    playerOutId: uuid(b.playerOutId, 'playerOutId'),
    playerInId: uuid(b.playerInId, 'playerInId'),
  };
  if (result.playerOutId === result.playerInId) {
    throw invalid({ playerInId: 'Must differ from playerOutId' });
  }
  req.validated = result;
});

// Checks how the match was decided and the penalty scores.
const validateFinish = middleware((req) => {
  const b = object(req.body === undefined ? {} : req.body);
  rejectUnknownFields(b, ['decidedBy', 'penaltiesHome', 'penaltiesAway']);
  const result = { decidedBy: b.decidedBy === undefined ? 'regular' : b.decidedBy };
  if (!DECISIONS.includes(result.decidedBy)) {
    throw invalid({ decidedBy: 'Invalid decision' });
  }
  for (const key of ['penaltiesHome', 'penaltiesAway']) {
    if (b[key] !== undefined) {
      result[key] = integer(b[key], key, 0);
    }
  }
  req.validated = result;
});

// POST /:id/corrections on a finished match. Everything is optional except the reason, but there
// must be at least one change. To change a goal (its scorer, assist or minute), remove it and add
// the new one in the same request.
const MAX_CORRECTION_ITEMS = 50;

function list(value, field) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_CORRECTION_ITEMS) {
    throw invalid({ [field]: `Expected an array of at most ${MAX_CORRECTION_ITEMS} items` });
  }
  return value;
}

function goalItem(input) {
  const b = object(input);
  rejectUnknownFields(b, ['teamId', 'playerId', 'assistPlayerId', 'minute', 'ownGoal']);
  if (b.ownGoal !== undefined && typeof b.ownGoal !== 'boolean') throw invalid({ ownGoal: 'Expected boolean' });
  return {
    teamId: uuid(b.teamId, 'teamId'),
    playerId: uuid(b.playerId, 'playerId'),
    minute: integer(b.minute, 'minute', 0, 150),
    ownGoal: b.ownGoal ?? false,
    assistPlayerId: b.assistPlayerId == null ? null : uuid(b.assistPlayerId, 'assistPlayerId'),
  };
}

function cardItem(input) {
  const b = object(input);
  rejectUnknownFields(b, ['teamId', 'playerId', 'card', 'minute']);
  if (!['yellow', 'red'].includes(b.card)) throw invalid({ card: 'Expected yellow or red' });
  return {
    teamId: uuid(b.teamId, 'teamId'),
    playerId: uuid(b.playerId, 'playerId'),
    minute: integer(b.minute, 'minute', 0, 150),
    card: b.card,
  };
}

const validateCorrection = middleware((req) => {
  const b = object(req.body);
  rejectUnknownFields(b, ['reason', 'removeEventIds', 'addGoals', 'addCards', 'decidedBy', 'penaltiesHome', 'penaltiesAway', 'awardedTo']);

  const reason = typeof b.reason === 'string' ? b.reason.trim() : '';
  if (!reason || reason.length > 500) throw invalid({ reason: 'Expected a reason of 1–500 characters' });

  const result = {
    reason,
    removeEventIds: b.removeEventIds === undefined ? [] : uuidArray(b.removeEventIds, 'removeEventIds'),
    addGoals: list(b.addGoals, 'addGoals').map(goalItem),
    addCards: list(b.addCards, 'addCards').map(cardItem),
  };
  if (result.removeEventIds.length > MAX_CORRECTION_ITEMS) throw invalid({ removeEventIds: 'Too many events' });

  // Result fields: only the ones sent are changed (undefined = keep what the match has).
  if (b.decidedBy !== undefined) {
    if (!DECISIONS.includes(b.decidedBy)) throw invalid({ decidedBy: 'Invalid decision' });
    result.decidedBy = b.decidedBy;
  }
  for (const key of ['penaltiesHome', 'penaltiesAway']) {
    if (b[key] !== undefined) result[key] = b[key] === null ? null : integer(b[key], key, 0, 99);
  }
  // a team id awards the win to that team; null takes an earlier award back
  if (b.awardedTo !== undefined) result.awardedTo = b.awardedTo === null ? null : uuid(b.awardedTo, 'awardedTo');

  const changes = result.removeEventIds.length + result.addGoals.length + result.addCards.length;
  const resultFields = ['decidedBy', 'penaltiesHome', 'penaltiesAway', 'awardedTo'].some((k) => k in result);
  if (!changes && !resultFields) throw invalid({ body: 'Nothing to correct' });

  req.validated = result;
});

module.exports = {
  UUID,
  isUUID,
  uuid,
  integer,
  object,
  parseDate,
  validateParams,
  validateMatchQuery,
  validateLineup,
  validateStart,
  validateGoal,
  validateCard,
  validateSubstitution,
  validateFinish,
  validateCorrection,
};
