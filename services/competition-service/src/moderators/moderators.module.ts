import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { IntegrationsModule } from '../integrations/integrations.module.js';
import { TournamentsModule } from '../tournaments/tournaments.module.js';
import { TournamentModerator } from './entities/tournament-moderator.entity.js';
import { ModeratorsController, MyModerationController } from './moderators.controller.js';
import { ModeratorsService } from './moderators.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([TournamentModerator]), AuthModule, IntegrationsModule, TournamentsModule],
  controllers: [ModeratorsController, MyModerationController],
  providers: [ModeratorsService],
  exports: [ModeratorsService],
})
export class ModeratorsModule {}
