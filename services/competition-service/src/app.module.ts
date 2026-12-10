import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { AuthModule } from './auth/auth.module.js';
import { BracketsModule } from './brackets/brackets.module.js';
import { InternalModule } from './internal/internal.module.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { ModeratorsModule } from './moderators/moderators.module.js';
import { PublicApiModule } from './public-api/public-api.module.js';
import { RedisModule } from './redis/redis.module.js';
import { TeamsModule } from './teams/teams.module.js';
import { TournamentsModule } from './tournaments/tournaments.module.js';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      uuidExtension: 'pgcrypto',
      autoLoadEntities: true,
      // development only: production needs migrations (platform contracts)
      synchronize: process.env.NODE_ENV !== 'production',
    }),
    AuthModule,
    MessagingModule,
    RedisModule,
    TournamentsModule,
    ModeratorsModule,
    TeamsModule,
    BracketsModule,
    PublicApiModule,
    InternalModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
