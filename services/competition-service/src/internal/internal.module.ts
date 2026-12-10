import { Module } from '@nestjs/common';
import { ModeratorsModule } from '../moderators/moderators.module.js';
import { TeamsModule } from '../teams/teams.module.js';
import { InternalController } from './internal.controller.js';

@Module({
  imports: [TeamsModule, ModeratorsModule],
  controllers: [InternalController],
})
export class InternalModule {}
