import { Injectable, OnModuleInit } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { IsArray, IsUUID, validateSync } from 'class-validator';
import { DataSource } from 'typeorm';
import { rolesToStore } from '../../common/roles.js';
import { User } from '../../users/entities/users.entity.js';
import { ProcessedEvent } from '../entities/processed-event.entity.js';
import { BadMessageError, RabbitService } from '../rabbit.service.js';

const QUEUE = 'users.auth_events';

/** the fields user-service uses; auth-service sends more, which are ignored */
export class RoleChangedEvent {
  @IsUUID()
  eventId: string;

  @IsUUID()
  userId: string;

  @IsArray()
  role: string[];
}

export function parseRoleChanged(raw: unknown): RoleChangedEvent {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new BadMessageError('not an object');
  const event = plainToInstance(RoleChangedEvent, raw);
  const [error] = validateSync(event);
  if (error) throw new BadMessageError(Object.values(error.constraints ?? {})[0] ?? `${error.property} is invalid`);
  return event;
}

/**
 * auth.user_role_changed -> keeps the copy of the roles in users.role up to date.
 * The event id is saved in the same transaction, so a message delivered twice changes nothing.
 */
@Injectable()
export class AuthEventsConsumer implements OnModuleInit {
  constructor(
    private readonly rabbit: RabbitService,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit() {
    if (!this.rabbit.enabled) return;
    await this.rabbit.consume({
      queue: QUEUE,
      keys: ['auth.user_role_changed'],
      handler: (_key, event) => this.roleChanged(event),
      isReady: () => this.dataSource.query('SELECT 1').then(() => true, () => false),
    });
  }

  private async roleChanged(raw: unknown): Promise<void> {
    const { eventId, userId, role } = parseRoleChanged(raw);
    await this.dataSource.transaction(async (m) => {
      const inserted = await m
        .createQueryBuilder()
        .insert()
        .into(ProcessedEvent)
        .values({ eventId })
        .orIgnore()
        .returning('event_id')
        .execute();
      if (inserted.raw.length === 0) return;
      // no profile yet: nothing to update, POST /me copies the roles from the token
      await m.update(User, { id: userId }, { role: rolesToStore(role) });
    });
  }
}
