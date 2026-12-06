import { randomUUID } from 'node:crypto';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqplib';

export const EXCHANGE = 'ft.events'; // one topic exchange for the whole platform
const RETRY_MS = 3000;

type Connection = Awaited<ReturnType<typeof amqp.connect>>;

@Injectable()
export class RabbitService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitService.name);
  private readonly url = process.env.RABBITMQ_URL;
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
    await this.channel?.close().catch(() => undefined);
    await this.connection?.close().catch(() => undefined);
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

  private async connect(): Promise<void> {
    while (!this.closing) {
      try {
        const connection = await amqp.connect(this.url);
        connection.on('error', (err) => this.logger.warn(`connection error: ${err.message}`));
        connection.on('close', () => {
          this.connection = null;
          this.channel = null;
          if (!this.closing) {
            this.logger.warn('connection closed, reconnecting');
            setTimeout(() => void this.connect(), RETRY_MS);
          }
        });
        const channel = await connection.createChannel();
        await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
        this.connection = connection;
        this.channel = channel;
        this.logger.log(`connected, exchange "${EXCHANGE}" ready`);
        return;
      } catch (err) {
        this.logger.warn(`not reachable yet (${(err as Error).message}), retrying in ${RETRY_MS / 1000}s`);
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
    }
  }
}
