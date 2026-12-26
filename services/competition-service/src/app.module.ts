import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { AuthModule } from './auth/auth.module.js';
import { BracketsModule } from './brackets/brackets.module.js';
import { openDatabase } from './database/open-database.js';
import { ImagesModule } from './images/images.module.js';
import { InternalModule } from './internal/internal.module.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { MIGRATIONS } from './migrations/index.js';
import { ModeratorsModule } from './moderators/moderators.module.js';
import { TeamsModule } from './teams/teams.module.js';
import { TournamentsModule } from './tournaments/tournaments.module.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres' as const,
        url: process.env.DATABASE_URL,
        uuidExtension: 'pgcrypto' as const,
        autoLoadEntities: true,
        synchronize: false, // tables only change through migrations (see open-database.ts)
        migrations: MIGRATIONS,
      }),
      dataSourceFactory: (options) => openDatabase(options!, 'tournaments'),
    }),
    AuthModule,
    MessagingModule,
    TournamentsModule,
    ModeratorsModule,
    TeamsModule,
    BracketsModule,
    InternalModule,
    ImagesModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
