'use strict';
const { invalidInput } = require('../lib/errors');

// PostgreSQL UUID format; the contract does not restrict UUID version.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ['scheduled', 'live', 'finished', 'cancelled'];
const SORTS = ['scheduledAt', 'startedAt'];

function validateMatchId(req, _res, next) {
  if (!UUID.test(req.params.id)) return next(invalidInput({ id: 'Expected a UUID' }));
  req.params.id = req.params.id.toLowerCase();
  return next();
}

// Accept ISO calendar dates and full timestamps with explicit timezone.
function parseDate(value, endOfDay = false) {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/.exec(value);
  if (!m) return null;
  const day = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00.000Z`);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value.slice(0, 10)) return null;
  const result = value.length === 10
    ? new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`)
    : new Date(value);
  return Number.isFinite(result.getTime()) ? result : null;
}

function validateMatchQuery(req, _res, next) {
  const q = req.query;
  const fields = Object.create(null);
  const result = { page: 1, limit: 20, sort: 'scheduledAt', order: 'ASC' };
  const allowed = ['tournamentId', 'teamId', 'status', 'from', 'to', 'sort', 'order', 'page', 'limit'];
  for (const key of Object.keys(q)) {
    if (!allowed.includes(key)) fields[key] = 'Unknown filter';
  }
  for (const key of ['tournamentId', 'teamId']) {
    if (q[key] === undefined) continue;
    if (typeof q[key] !== 'string' || !UUID.test(q[key])) fields[key] = 'Expected a UUID';
    else result[key] = q[key].toLowerCase();
  }
  if (q.status !== undefined) {
    if (!STATUSES.includes(q.status)) fields.status = 'Expected scheduled, live, finished or cancelled';
    else result.status = q.status;
  }
  if (q.sort !== undefined) {
    if (!SORTS.includes(q.sort)) fields.sort = 'Expected scheduledAt or startedAt';
    else result.sort = q.sort;
  }
  if (q.order !== undefined) {
    if (typeof q.order !== 'string' || !['ASC', 'DESC'].includes(q.order.toUpperCase())) fields.order = 'Expected asc or desc';
    else result.order = q.order.toUpperCase();
  }
  for (const key of ['from', 'to']) {
    if (q[key] === undefined) continue;
    const parsed = parseDate(q[key], key === 'to');
    if (!parsed) fields[key] = 'Expected a valid ISO date or timestamp with timezone';
    else result[key] = parsed;
  }
  if (result.from && result.to && result.from > result.to) fields.to = 'Must be on or after from';
  for (const key of ['page', 'limit']) {
    if (q[key] === undefined) continue;
    const n = typeof q[key] === 'string' && /^\d+$/.test(q[key]) ? Number(q[key]) : NaN;
    if (!Number.isSafeInteger(n) || n < 1 || (key === 'limit' && n > 50)) fields[key] = key === 'limit' ? 'Expected integer 1–50' : 'Expected a positive integer';
    else result[key] = n;
  }
  if (!Number.isSafeInteger((result.page - 1) * result.limit)) fields.page = 'Pagination offset is too large';
  if (Object.keys(fields).length) return next(invalidInput(fields));
  req.validatedQuery = result;
  return next();
}

module.exports = { validateMatchId, validateMatchQuery };
