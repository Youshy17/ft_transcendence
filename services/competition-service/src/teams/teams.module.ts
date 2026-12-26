import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { ImagesModule } from '../images/images.module.js';
import { IntegrationsModule } from '../integrations/integrations.module.js';
import { TournamentsModule } from '../tournaments/tournaments.module.js';
import { TeamMember } from './entities/team-member.entity.js';
import { TeamRequest } from './entities/team-request.entity.js';
import { Team } from './entities/team.entity.js';
import { RequestsController } from './requests.controller.js';
import { RequestsService } from './requests.service.js';
import { TeamsController } from './teams.controller.js';
import { TeamsService } from './teams.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Team, TeamMember, TeamRequest]), AuthModule, IntegrationsModule, TournamentsModule, ImagesModule],
  controllers: [TeamsController, RequestsController],
  providers: [TeamsService, RequestsService],
  exports: [TeamsService],
})
export class TeamsModule {}
