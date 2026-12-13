'use strict';
const { ROUTES,validateCompetitionEvent }=require('../services/fixtures');
const QUEUE='matches.competition_events';
function createCompetitionConsumer({fixtureService,exchange='ft.events',logger=console}) {
  return async function registerCompetitionConsumer(channel) {
    await channel.assertQueue(QUEUE,{durable:true});
    for(const key of ROUTES) await channel.bindQueue(QUEUE,exchange,key);
    await channel.prefetch(1);
    // Do not ACK until processEvent has committed. Invalid deliveries are rejected without requeue.
    // Transient failures are requeued with delay; a production DLQ/retry policy is still needed.
    await channel.consume(QUEUE,message=>{
      if(!message) {logger.error('Competition consumer cancelled by broker');void channel.close().catch(()=>{});return;}
      void (async()=>{
        let event;const key=message.fields.routingKey;
        try {event=validateCompetitionEvent(key,JSON.parse(message.content.toString('utf8')));}
        catch(error){logger.error('Invalid competition event',error.message);channel.nack(message,false,false);return;}
        try {await fixtureService.processEvent(key,event);}
        catch(error){logger.error('Competition event failed',event.eventId,error.message);
          const bad=error.statusCode===400;
          if(!bad) await new Promise(resolve=>setTimeout(resolve,3000));
          channel.nack(message,false,!bad);return;}
        channel.ack(message);
      })().catch(error=>logger.error('Delivery channel closed or failed',error.message));
    },{noAck:false});
    logger.info('Competition consumer registered');
  };
}
module.exports={QUEUE,createCompetitionConsumer};
