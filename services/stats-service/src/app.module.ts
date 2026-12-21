import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { openDatabase } from './database/open-database.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { MIGRATIONS } from './migrations/index.js';
import { PlayersModule } from './players/players.module.js';
import { TeamsModule } from './teams/teams.module.js';
import { TournamentsModule } from './tournaments/tournaments.module.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres' as const,
        url: process.env.DATABASE_URL,
        autoLoadEntities: true,
        synchronize: false, // tables change only through src/migrations, run by openDatabase at every start
        migrations: MIGRATIONS,
      }),
      dataSourceFactory: (options) => openDatabase(options!, 'tournaments'),
    }),
    MessagingModule,
    PlayersModule,
    TeamsModule,
    TournamentsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
