import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';

export const EXCHANGE = 'ft.events'; // one topic exchange for the whole platform
const RETRY_MS = 3000;

type Connection = Awaited<ReturnType<typeof amqp.connect>>;

// user-service only publishes: it consumes no events.
@Injectable()
export class RabbitService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitService.name);
  private readonly url = process.env.RABBITMQ_URL;
  private connection: Connection | null = null;
  private channel: amqp.Channel | null = null;
  private closing = false;

  // without RABBITMQ_URL the service runs without events
  get enabled(): boolean {
    return Boolean(this.url);
  }

  isUp(): boolean {
    return this.channel !== null;
  }

  onModuleInit() {
    // don't wait for the broker at startup; /health says "down" until we are connected
    if (this.enabled) void this.connect();
  }

  async onModuleDestroy() {
    this.closing = true;
    await this.connection?.close().catch(() => undefined); // closes its channels too
  }

  /** Sends `{ eventId, v: 1, occurredAt, ...data }`. Throws when not connected. */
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

  private async connect(): Promise<void> {
    while (!this.closing) {
      let connection: Connection | undefined;
      try {
        connection = await amqp.connect(this.url);
        connection.on('error', (err) => this.logger.warn(`connection error: ${err.message}`));
        const channel = await connection.createChannel();
        this.watch(channel, connection);
        await channel.assertExchange(EXCHANGE, 'topic', { durable: true });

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

  // a broken channel closes the connection, so everything reconnects cleanly
  private watch(channel: amqp.Channel, connection: Connection) {
    channel.on('error', (err) => {
      this.logger.warn(`channel error: ${err.message}`);
      void connection.close().catch(() => undefined);
    });
  }
}
