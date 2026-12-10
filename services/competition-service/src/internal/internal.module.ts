import { Module } from '@nestjs/common';
import { BracketsModule } from '../brackets/brackets.module.js';
import { ModeratorsModule } from '../moderators/moderators.module.js';
import { TeamsModule } from '../teams/teams.module.js';
import { InternalController } from './internal.controller.js';

@Module({
  imports: [TeamsModule, ModeratorsModule, BracketsModule],
  controllers: [InternalController],
})
export class InternalModule {}
