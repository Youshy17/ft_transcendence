'use strict';
const amqp=require('amqplib');
const enabled=Boolean(process.env.RABBITMQ_URL);
const EXCHANGE='ft.events';
let connection=null,channel=null,consumer=null,closing=false,loop=null,markReady;
const ready=new Promise(resolve=>{markReady=resolve;});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function connect(registerConsumer) {
  if(!enabled||closing) return Promise.resolve();
  if(loop) return loop;
  loop=(async()=>{
    while(!closing){
      let conn;
      try {
        conn=await amqp.connect(process.env.RABBITMQ_URL); connection=conn;
        conn.on('error',e=>console.error('RabbitMQ connection error:',e.message));
        const disconnected=new Promise(resolve=>conn.once('close',resolve));
        if(closing) break;
        // Separate channels: confirm publishing and consuming must not interfere.
        const pub=await conn.createConfirmChannel();
        const sub=await conn.createChannel();
        for(const ch of [pub,sub]){
          ch.on('error',e=>console.error('RabbitMQ channel error:',e.message));
          ch.once('close',()=>{channel=null;consumer=null;void conn.close().catch(()=>{});});
        }
        await pub.assertExchange(EXCHANGE,'topic',{durable:true});
        channel=pub;consumer=sub;
        if(registerConsumer) await registerConsumer(sub);
        if(!channel||!consumer) throw new Error('RabbitMQ closed during setup');
        markReady();console.log('RabbitMQ connected');
        await disconnected;
      }catch(e){console.error('RabbitMQ setup failed:',e.message);}
      finally{channel=null;consumer=null;connection=null;if(conn) await conn.close().catch(()=>{});}
      if(!closing) await sleep(3000);
    }
  })();
  return loop;
}
async function check(){return !enabled?'disabled':connection&&channel&&consumer?'up':'down';}
async function publish(routingKey,payload){
  const ch=channel;if(!ch) throw new Error('RabbitMQ publisher not ready');
  // Each call waits for its own publisher confirm; a timeout does not prove non-delivery.
  let timer;
  try {await new Promise((resolve,reject)=>{
    timer=setTimeout(()=>reject(new Error('RabbitMQ confirm timeout')),3000);
    ch.publish(EXCHANGE,routingKey,Buffer.from(JSON.stringify(payload)),{persistent:true,contentType:'application/json',messageId:payload.eventId},err=>err?reject(err):resolve());
  });} finally {clearTimeout(timer);}
}
async function close(){closing=true;const conn=connection;if(conn) await conn.close().catch(()=>{});}
module.exports={enabled,EXCHANGE,ready,connect,check,publish,close,getChannel:()=>channel};
