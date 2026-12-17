'use strict';
const { isUUID }=require('../middleware/validate');
const { ApiError }=require('../lib/errors');
const { matchRoom,tournamentRoom }=require('./broadcast');
const PATH='/ws/matches/socket.io';

function installHandlers(io,{verifyAccessToken,getMatch,logger=console}) {
  io.use((socket,next)=>{
    const token=socket.handshake.auth?.token;
    if(token===undefined) { socket.data.auth=null; return next(); }
    try {
      if(typeof token!=='string'||!token) throw new Error('Invalid token');
      socket.data.auth=verifyAccessToken(token);
      return next();
    } catch(_error) { return next(new Error('invalid_token')); }
  });
  io.on('connection',socket=>{
    // Serialize watch/unwatch on a socket, including the asynchronous DB lookup.
    let pending=Promise.resolve(), queued=0;
    function listen(name,field,operation) {
      socket.on(name,(body,ack)=>{
        const reply=typeof ack==='function'?ack:()=>{};
        if(!body||typeof body!=='object'||Array.isArray(body)||!isUUID(body[field])) {
          return reply({ok:false,error:'invalid_input'});
        }
        if(queued>=32) return reply({ok:false,error:'too_many_requests'});
        const id=body[field].toLowerCase();
        queued++;
        pending=pending.then(async()=>{
          if(!socket.connected) return;
          try { const result=await operation(id); if(socket.connected) reply(result); }
          catch(error) {
            if(!(error instanceof ApiError)) logger.error('Socket.IO room operation failed',name,error.message);
            if(socket.connected) reply({ok:false,error:error instanceof ApiError?error.code:'internal_error'});
          }
        }).catch(error=>logger.error('Socket.IO acknowledgement failed',error.message)).finally(()=>{queued--;});
      });
    }
    async function join(room) {
      if(socket.rooms.has(room)) return;
      if(socket.rooms.size>=101) throw new ApiError(429,'too_many_rooms','Too many room subscriptions.');
      await socket.join(room);
    }
    listen('match:watch','matchId',async id=>{
      const room=matchRoom(id);
      const already=socket.rooms.has(room);
      // Join before the snapshot so changes during the read can reach the client.
      // Clients should reconcile the snapshot with incoming events / refetch as needed.
      await join(room);
      try { return {ok:true,match:await getMatch(id)}; }
      catch(error) { if(!already) await socket.leave(room); throw error; }
    });
    listen('match:unwatch','matchId',async id=>{await socket.leave(matchRoom(id));return {ok:true};});
    // Public tournament rooms need no extra competition-service HTTP request.
    listen('tournament:watch','tournamentId',async id=>{await join(tournamentRoom(id));return {ok:true};});
    listen('tournament:unwatch','tournamentId',async id=>{await socket.leave(tournamentRoom(id));return {ok:true};});
    // No socket handlers for writes; moderator writes remain HTTP-only.
  });
}

async function createRealtime(server,{redis,verifyAccessToken,getMatch,logger=console}) {
  const { Server }=require('socket.io');
  const io=new Server(server,{path:PATH,maxHttpBufferSize:64*1024});
  let pubClient,subClient;
  try {
    if(redis.enabled) {
      const { createAdapter }=require('@socket.io/redis-adapter');
      pubClient=redis.client.duplicate({lazyConnect:true,connectTimeout:5000});
      subClient=redis.client.duplicate({lazyConnect:true,connectTimeout:5000});
      for(const connection of [pubClient,subClient]) connection.on('error',error=>logger.error('Socket.IO Redis connection error',error.message));
      let timer;
      try {
        await Promise.race([
          Promise.all([pubClient.connect(),subClient.connect()]),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Socket.IO Redis startup timeout')),8000);})
        ]);
      } finally { clearTimeout(timer); }
      io.adapter(createAdapter(pubClient,subClient,{key:'matches:io'}));
      logger.info('Socket.IO Redis adapter initialized');
    } else logger.warn('REDIS_URL missing: Socket.IO is local-only');
    installHandlers(io,{verifyAccessToken,getMatch,logger});
  } catch(error) {
    if(pubClient) pubClient.disconnect();
    if(subClient) subClient.disconnect();
    await io.close().catch(()=>{});
    throw error;
  }
  return {io,async close(){
    try { await io.close(); }
    finally { if(pubClient) pubClient.disconnect();if(subClient) subClient.disconnect(); }
  }};
}
module.exports={PATH,createRealtime,installHandlers};
