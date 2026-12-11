import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { HttpException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';

export const EXCHANGE = 'ft.events'; // one topic exchange for the whole platform
const RETRY_MS = 3000;
// waits between attempts when a message fails for a technical reason (database restarting...)
const HANDLER_RETRIES_MS = [1000, 2000, 4000, 8000, 16000];

type Connection = Awaited<ReturnType<typeof amqp.connect>>;
type Handler = (routingKey: string, event: any) => Promise<void>;
interface Consumer {
  queue: string;
  keys: string[];
  handler: Handler;
  /** can the handler work at all? (is its database up?) While it can't, messages wait instead of being dropped */
  isReady: () => Promise<boolean>;
}

/** a message that can never be applied: it is logged and dropped, not retried */
export class BadMessageError extends Error {}

@Injectable()
export class RabbitService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitService.name);
  private readonly url = process.env.RABBITMQ_URL;
  private readonly consumers: Consumer[] = [];
  private connection: Connection | null = null;
  private channel: amqp.Channel | null = null;
  private closing = false;

  /** false when RABBITMQ_URL is not set (the service then runs without events) */
  get enabled(): boolean {
    return Boolean(this.url);
  }

  isUp(): boolean {
    return this.channel !== null;
  }

  onModuleInit() {
    // Don't block start-up: the broker may still be booting. /health says "down" until connected.
    if (this.enabled) void this.connect();
  }

  async onModuleDestroy() {
    this.closing = true;
    await this.connection?.close().catch(() => undefined); // closes its channels too
  }

  /**
   * Publishes `{ eventId, v: 1, occurredAt, ...data }` with routing key `<domain>.<event>`.
   * Throws when not connected, so the caller knows the event was not sent.
   */
  publish(routingKey: string, data: Record<string, unknown>): string {
    if (!this.channel) throw new Error('RabbitMQ channel not ready');
    const eventId = randomUUID();
    const body = { eventId, v: 1, occurredAt: new Date().toISOString(), ...data };
    this.channel.publish(EXCHANGE, routingKey, Buffer.from(JSON.stringify(body)), {
      persistent: true,
      contentType: 'application/json',
      messageId: eventId,
    });
    return eventId;
  }

  /**
   * Durable queue bound to these routing keys; created again after every reconnection.
   * One message at a time, in order. Acked after the handler finished (so after its commit).
   */
  async consume(consumer: Consumer): Promise<void> {
    this.consumers.push(consumer);
    if (this.connection) await this.startConsumer(this.connection, consumer);
  }

  private async startConsumer(connection: Connection, consumer: Consumer) {
    const { queue, keys } = consumer;
    const channel = await connection.createChannel();
    this.watch(channel, connection);
    await channel.assertQueue(queue, { durable: true });
    for (const key of keys) await channel.bindQueue(queue, EXCHANGE, key);
    await channel.prefetch(1);
    await channel.consume(queue, async (msg) => {
      if (!msg) return;
      const outcome = await this.handle(msg, consumer);
      try {
        if (outcome === 'done') channel.ack(msg);
        if (outcome === 'drop') channel.nack(msg, false, false); // never requeued: it can't loop
      } catch {
        /* the channel closed meanwhile: RabbitMQ delivers the message again */
      }
    });
    this.logger.log(`consuming "${queue}" (${keys.join(', ')})`);
  }

  /** done = applied (or already applied); leave = we are stopping, RabbitMQ delivers it again later */
  private async handle(msg: amqp.ConsumeMessage, { handler, isReady }: Consumer): Promise<'done' | 'drop' | 'leave'> {
    const key = msg.fields.routingKey;
    for (let attempt = 0; ; attempt++) {
      try {
        let event: unknown;
        try {
          event = JSON.parse(msg.content.toString());
        } catch {
          throw new BadMessageError('not JSON');
        }
        await handler(key, event);
        return 'done';
      } catch (err) {
        const refused = err instanceof BadMessageError || err instanceof HttpException;
        if (!refused && this.closing) return 'leave';
        const lastAttempt = attempt >= HANDLER_RETRIES_MS.length;
        if (refused || (lastAttempt && (await isReady()))) {
          this.logger.error(`${key} dropped: ${(err as Error).message} | ${msg.content.toString().slice(0, 500)}`);
          return 'drop';
        }
        const wait = HANDLER_RETRIES_MS[Math.min(attempt, HANDLER_RETRIES_MS.length - 1)];
        this.logger.warn(`${key} failed (${(err as Error).message}), trying again in ${wait / 1000}s`);
        await sleep(wait);
        if (this.closing) return 'leave';
      }
    }
  }

  private async connect(): Promise<void> {
    while (!this.closing) {
      let connection: Connection | undefined;
      try {
        connection = await amqp.connect(this.url);
        connection.on('error', (err) => this.logger.warn(`connection error: ${err.message}`));
        const channel = await connection.createChannel();
        this.watch(channel, connection);
        await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
        for (const consumer of this.consumers) await this.startConsumer(connection, consumer);

        connection.on('close', () => {
          this.connection = null;
          this.channel = null;
          if (this.closing) return;
          this.logger.warn('connection closed, reconnecting');
          setTimeout(() => void this.connect(), RETRY_MS);
        });
        this.connection = connection;
        this.channel = channel;
        this.logger.log(`connected, exchange "${EXCHANGE}" ready`);
        return;
      } catch (err) {
        await connection?.close().catch(() => undefined);
        this.logger.warn(`not reachable yet (${(err as Error).message}), retrying in ${RETRY_MS / 1000}s`);
        await sleep(RETRY_MS);
      }
    }
  }

  /** a channel that breaks on its own takes the connection down, so everything is rebuilt cleanly */
  private watch(channel: amqp.Channel, connection: Connection) {
    channel.on('error', (err) => {
      this.logger.warn(`channel error: ${err.message}`);
      void connection.close().catch(() => undefined);
    });
  }
}
