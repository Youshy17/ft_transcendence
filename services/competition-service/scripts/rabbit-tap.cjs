// Runs INSIDE the competition-service container (the e2e scripts start it with docker compose exec).
// Prints every message of ft.events as one JSON line, and publishes the {key, event} lines it reads on stdin.
const readline = require('node:readline');
const amqp = require('amqplib');

(async () => {
  const connection = await amqp.connect(process.env.RABBITMQ_URL);
  const channel = await connection.createChannel();
  await channel.assertExchange('ft.events', 'topic', { durable: true });
  const { queue } = await channel.assertQueue('', { exclusive: true, autoDelete: true });
  await channel.bindQueue(queue, 'ft.events', '#');
  await channel.consume(queue, (m) => {
    let event; try { event = JSON.parse(m.content.toString()); } catch { event = null; }
    console.log(JSON.stringify({ key: m.fields.routingKey, persistent: m.properties.deliveryMode === 2, event }));
  }, { noAck: true });
  console.log(JSON.stringify({ key: 'ready' }));

  const input = readline.createInterface({ input: process.stdin });
  input.on('line', (line) => {
    const { key, event, raw } = JSON.parse(line);
    channel.publish('ft.events', key, Buffer.from(raw ?? JSON.stringify(event)), { persistent: true });
  });
  input.on('close', async () => { await connection.close().catch(() => {}); process.exit(0); });
  connection.on('error', () => {});
})().catch((err) => { console.error(err); process.exit(1); });
