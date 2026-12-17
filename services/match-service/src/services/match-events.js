'use strict';
const { randomUUID }=require('node:crypto');
const { ApiError }=require('../lib/errors');
const { replay,orderEvents,score,assertTeam }=require('./on-pitch');
const { finishResult }=require('./finish');
const { groupLineups,allPlayers }=require('./lineups');
const { makeEvent }=require('./integration-events');
const { MATCH_FIELDS,EVENT_FIELDS,pick }=require('./matches');
const { matchUpdated,matchRoomEvent }=require('../realtime/broadcast');
function fail(status,code,message,details) { throw new ApiError(status,code,message,details); }
function createModerationService({sequelize,Match,Lineup,MatchEvent,competition,assertCanModerate,publishAll,broadcastAll=()=>{}}) {
  async function readMatch(id) {
    const match=await Match.findByPk(id);
    if (!match) fail(404,'match_not_found','Match not found.');
    return match;
  }
  async function write(id,actor,status,operation,prepare) {
    const existing=await readMatch(id);
    await assertCanModerate(actor,existing);
    // Network lookups before the lock, then verify state and identity inside the transaction.
    const prepared=prepare?await prepare(existing):undefined;
    const result=await sequelize.transaction(async transaction=>{
      const match=await Match.findByPk(id,{transaction,lock:transaction.LOCK.UPDATE});
      if(!match) fail(404,'match_not_found','Match not found.');
      if(match.tournamentId!==existing.tournamentId) fail(409,'invalid_input','Match changed during authorization.');
      if(match.status!==status) fail(409,status==='live'?'match_not_live':'match_not_scheduled',`Match must be ${status}.`);
      return operation(match,transaction,prepared);
    });
    broadcastAll(result.realtime);
    await publishAll(result.events);
    return result.data;
  }
  const lineups=(match,transaction)=>Lineup.findAll({where:{matchId:match.id},transaction});
  const activeEvents=(match,transaction)=>MatchEvent.findAll({where:{matchId:match.id,deletedAt:null},order:[['minute','ASC'],['createdAt','ASC'],['id','ASC']],transaction});
  const event=(key,actor,notify,match,data)=>makeEvent(key,actor.sub,notify,{matchId:match.id,tournamentId:match.tournamentId,...data});
  function eventPlayers(e) {return [e.playerId,e.assistPlayerId,e.playerInId].filter(Boolean);}
  async function setLineup(id,teamId,b,actor) {
    return write(id,actor,'scheduled',async(match,transaction,roster)=>{
      assertTeam(match,teamId);
      const ids=[...b.starters,...b.bench];
      const missing=ids.filter(p=>!roster.includes(p));
      if(missing.length) fail(422,'player_not_in_team','Players are not in this team roster.',{playerIds:missing});
      const rows=await lineups(match,transaction);
      const overlap=rows.filter(r=>r.teamId!==teamId&&ids.includes(r.userId)).map(r=>r.userId);
      if(overlap.length) fail(422,'player_not_in_team','Players already belong to the other lineup.',{playerIds:overlap});
      await Lineup.destroy({where:{matchId:id,teamId},transaction});
      await Lineup.bulkCreate([...b.starters.map(userId=>({matchId:id,teamId,userId,role:'starter'})),...b.bench.map(userId=>({matchId:id,teamId,userId,role:'bench'}))],{transaction,validate:true});
      return {data:{teamId,...b},realtime:[matchRoomEvent('match:lineup_updated',id,{matchId:id,teamId,...b})],events:[event('match.lineup_set',actor,ids,match,{teamId,...b})]};
    },async match=>{assertTeam(match,teamId);return competition.getRoster(teamId,match.tournamentId);});
  }
  async function start(id,actor) {
    return write(id,actor,'scheduled',async(match,transaction)=>{
      const rows=await lineups(match,transaction); const grouped=groupLineups(match,rows);
      const missing=[grouped.home,grouped.away].filter(t=>!t.starters.length).map(t=>t.teamId);
      if(missing.length) fail(409,'lineup_missing','Both teams need starters.',{teamIds:missing});
      await match.update({status:'live',startedAt:new Date(),startedById:actor.sub},{transaction});
      return {data:pick(match,MATCH_FIELDS),realtime:[matchUpdated(pick(match,MATCH_FIELDS))],events:[event('match.started',actor,allPlayers(rows),match,{homeTeamId:match.homeTeamId,awayTeamId:match.awayTeamId,startedAt:match.startedAt,lineups:grouped,homeScore:match.homeScore,awayScore:match.awayScore,winnerTeamId:match.winnerTeamId,decidedBy:match.decidedBy})]};
    });
  }
  async function addEvent(id,kind,b,actor) {
    return write(id,actor,'live',async(match,transaction)=>{
      assertTeam(match,b.teamId);
      const rows=await lineups(match,transaction);const history=await activeEvents(match,transaction);
      const data={id:randomUUID(),matchId:id,type:kind,teamId:b.teamId,minute:b.minute,playerId:kind==='substitution'?b.playerOutId:b.playerId,assistPlayerId:b.assistPlayerId??null,ownGoal:b.ownGoal??false,card:b.card??null,playerInId:b.playerInId??null,createdById:actor.sub,createdAt:new Date()};
      // Check chronological history including the candidate event, so backdated events cannot invalidate later ones.
      replay(match,rows,orderEvents([...history,data]));
      const saved=await MatchEvent.create(data,{transaction});
      if(kind==='goal') await match.update(score(match,[...history,saved]),{transaction});
      const key={goal:'match.goal_scored',card:'match.card_given',substitution:'match.substitution'}[kind];
      const common={matchEventId:saved.id,teamId:b.teamId,minute:b.minute};
      const specific=kind==='goal'?{playerId:b.playerId,assistPlayerId:data.assistPlayerId,ownGoal:data.ownGoal}:kind==='card'?{playerId:b.playerId,card:b.card}:{playerOutId:b.playerOutId,playerInId:b.playerInId};
      const realtime=[matchRoomEvent('match:event_added',id,{matchId:id,event:pick(saved,EVENT_FIELDS)})];
      if(kind==='goal') realtime.push(matchUpdated(pick(match,MATCH_FIELDS)));
      return {data:pick(saved,EVENT_FIELDS),realtime,events:[event(key,actor,eventPlayers(data),match,{...common,...specific})]};
    });
  }
  async function undo(id,eventId,actor) {
    return write(id,actor,'live',async(match,transaction)=>{
      const history=await activeEvents(match,transaction); const target=history.find(e=>e.id===eventId);
      if(!target) fail(404,'event_not_found','Active match event not found.');
      const remaining=history.filter(e=>e.id!==eventId);
      // Protect valid history: undo dependent later events first if removing a substitution/red would invalidate them.
      try { replay(match,await lineups(match,transaction),remaining); }
      catch (error) { if(error instanceof ApiError) fail(409,'event_has_dependents','Undo dependent later events first.',{eventId,cause:error.code}); throw error; }
      await target.update({deletedAt:new Date(),deletedById:actor.sub},{transaction});
      await match.update(score(match,remaining),{transaction});
      return {data:{matchEventId:eventId,match:pick(match,MATCH_FIELDS)},realtime:[matchRoomEvent('match:event_removed',id,{matchId:id,eventId}),matchUpdated(pick(match,MATCH_FIELDS))],events:[event('match.event_deleted',actor,eventPlayers(target),match,{matchEventId:eventId,type:target.type})]};
    });
  }
  async function finish(id,b,actor) {
    return write(id,actor,'live',async(match,transaction)=>{
      const rows=await lineups(match,transaction);const history=await activeEvents(match,transaction);
      const scores=score(match,history);
      const decision=finishResult({...pick(match,MATCH_FIELDS),...scores},b);
      await match.update({...scores,...decision,status:'finished',finishedAt:new Date(),finishedById:actor.sub},{transaction});
      return {data:pick(match,MATCH_FIELDS),realtime:[matchUpdated(pick(match,MATCH_FIELDS))],events:[event('match.finished',actor,allPlayers(rows),match,{homeTeamId:match.homeTeamId,awayTeamId:match.awayTeamId,...scores,...decision,finishedAt:match.finishedAt})]};
    });
  }
  return {setLineup,start,addEvent,undo,finish};
}
module.exports={createModerationService};
