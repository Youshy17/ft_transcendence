import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MatchAppearance } from './match-appearance.entity.js';
import { PlayerTournamentStats } from './player-tournament-stats.entity.js';
import { PlayersController } from './players.controller.js';
import { PlayersService } from './players.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([PlayerTournamentStats, MatchAppearance])],
  controllers: [PlayersController],
  providers: [PlayersService],
})
export class PlayersModule {}
