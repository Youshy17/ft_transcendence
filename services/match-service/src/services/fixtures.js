'use strict';
const { Op, QueryTypes } = require('sequelize');
const { ApiError } = require('../lib/errors');
const { uuid, parseDate, integer, object } = require('../middleware/validate');
const { makeEvent } = require('./integration-events');
const { MATCH_FIELDS,pick }=require('./matches');
const { matchUpdated }=require('../realtime/broadcast');
const ROUTES = ['competition.fixture_ready','competition.fixture_scheduled','competition.tournament_cancelled'];
function date(value,field,nullable=false) {
  if (value == null && nullable) return null;
  const d = parseDate(value);
  if (!d || typeof value !== 'string' || !value.includes('T')) throw new Error(`Invalid ${field}`);
  return d;
}
function fixtureData(input) {
  const f=object(input);
  const data={fixtureId:uuid(f.fixtureId??f.id,'fixtureId'), tournamentId:uuid(f.tournamentId,'tournamentId'), homeTeamId:uuid(f.homeTeamId,'homeTeamId'), awayTeamId:uuid(f.awayTeamId,'awayTeamId'), scheduledAt:date(f.scheduledAt,'scheduledAt',true), round:f.round==null?null:integer(f.round,'round',0), knockout:f.knockout};
  if (data.homeTeamId===data.awayTeamId || typeof data.knockout!=='boolean') throw new Error('Invalid fixture teams or knockout');
  return data;
}
function validateCompetitionEvent(key,input) {
  if (!ROUTES.includes(key)) throw new Error('Unsupported routing key');
  const e=object(input);
  if (e.v!==1) throw new Error('Unsupported event version');
  const common={eventId:uuid(e.eventId,'eventId'),v:1,occurredAt:date(e.occurredAt,'occurredAt'),actorId:e.actorId==null?null:uuid(e.actorId,'actorId'),tournamentId:uuid(e.tournamentId,'tournamentId')};
  if(key===ROUTES[0]) return {...common,...fixtureData(e)};
  if(key===ROUTES[1]) {
    if (!Object.hasOwn(e,'scheduledAt')) throw new Error('Missing scheduledAt');
    return {...common,fixtureId:uuid(e.fixtureId,'fixtureId'),scheduledAt:date(e.scheduledAt,'scheduledAt',true)};
  }
  return common;
}
function createFixtureService({sequelize,Match,Lineup,competition,publishAll,broadcastAll=()=>{}}) {
  async function createMatchFromFixture(f,transaction) {
    const {fixtureId,...defaults}=f;
    const [match,created]=await Match.findOrCreate({where:{id:fixtureId},defaults:{...defaults,status:'scheduled',homeScore:0,awayScore:0},transaction});
    return {match,created};
  }
  // Lock tournament-level fixture creation/cancellation operations in addition to match rows.
  async function tournamentLock(id,transaction) {
    await sequelize.query('SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))',{replacements:{key:`matches:tournament:${id}`},type:QueryTypes.SELECT,transaction});
  }
  async function processEvent(key,event) {
    const result=await sequelize.transaction(async transaction=>{
      const inserted=await sequelize.query(`INSERT INTO matches.processed_events (event_id, processed_at) VALUES (:eventId, NOW()) ON CONFLICT (event_id) DO NOTHING RETURNING event_id`,{replacements:{eventId:event.eventId},type:QueryTypes.SELECT,transaction});
      if (!inserted.length) return {duplicate:true,events:[],realtime:[]};
      await tournamentLock(event.tournamentId,transaction);
      const events=[],realtime=[];
      if (key===ROUTES[0]) {
        const {eventId,v,occurredAt,actorId,...fixture}=event;
        const {match,created}=await createMatchFromFixture(fixture,transaction);
        if(created) realtime.push(matchUpdated(pick(match,MATCH_FIELDS)));
      } else if (key===ROUTES[1]) {
        const match=await Match.findByPk(event.fixtureId,{transaction,lock:transaction.LOCK.UPDATE});
        if (!match) throw new Error('Fixture not created yet; retry scheduling event');
        if(match.tournamentId!==event.tournamentId) throw new ApiError(400,'invalid_input','Fixture tournament mismatch.');
        await match.update({scheduledAt:event.scheduledAt},{transaction});
        realtime.push(matchUpdated(pick(match,MATCH_FIELDS)));
      } else if (key===ROUTES[2]) {
        const matches=await Match.findAll({where:{tournamentId:event.tournamentId,status:{[Op.in]:['scheduled','live']}},order:[['id','ASC']],transaction,lock:transaction.LOCK.UPDATE});
        for (const match of matches) {
          await match.update({status:'cancelled'},{transaction});
          realtime.push(matchUpdated(pick(match,MATCH_FIELDS)));
          const rows=await Lineup.findAll({where:{matchId:match.id},transaction});
          events.push(makeEvent('match.cancelled',event.actorId,rows.map(r=>r.userId),{matchId:match.id,tournamentId:match.tournamentId}));
        }
      } else throw new ApiError(400,'invalid_input','Unknown event.');
      return {duplicate:false,events,realtime};
    });
    broadcastAll(result.realtime);
    await publishAll(result.events);
    return result;
  }
  async function syncFixture(id) {
    if (await Match.findByPk(id)) throw new ApiError(409,'match_already_exists','Match already exists.');
    const raw=await competition.getFixture(id);
    // The internal fixture DTO is not fully specified in the design. Support id or fixtureId only.
    if (raw && (raw.homeTeamId==null || raw.awayTeamId==null)) throw new ApiError(409,'fixture_not_ready','Fixture does not have two teams.');
    let f;
    try { f=fixtureData(raw); if(f.fixtureId!==id) throw new Error('Fixture id mismatch'); }
    catch (_error) { throw new ApiError(503,'dependency_unavailable','Invalid fixture response from competition-service.'); }
    if (raw.status==='cancelled' || raw.status==='finished') throw new ApiError(409,'fixture_not_ready','Cannot recover a cancelled or finished fixture as scheduled.');
    const match=await sequelize.transaction(async transaction=>{
      await tournamentLock(f.tournamentId,transaction);
      const {match,created}=await createMatchFromFixture(f,transaction);
      if (!created) throw new ApiError(409,'match_already_exists','Match already exists.');
      return match;
    });
    broadcastAll([matchUpdated(pick(match,MATCH_FIELDS))]);
    return match;
  }
  return {processEvent,syncFixture,createMatchFromFixture};
}
module.exports={ROUTES,validateCompetitionEvent,createFixtureService};
