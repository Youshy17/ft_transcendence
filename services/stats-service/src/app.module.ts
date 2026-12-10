import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { PlayersModule } from './players/players.module.js';
import { TeamsModule } from './teams/teams.module.js';
import { TournamentsModule } from './tournaments/tournaments.module.js';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      autoLoadEntities: true,
      // development only: production needs migrations (platform contracts)
      synchronize: process.env.NODE_ENV !== 'production',
    }),
    MessagingModule,
    PlayersModule,
    TeamsModule,
    TournamentsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
