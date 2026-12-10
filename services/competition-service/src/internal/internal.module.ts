import { Module } from '@nestjs/common';
import { TeamsModule } from '../teams/teams.module.js';
import { InternalController } from './internal.controller.js';

@Module({
  imports: [TeamsModule],
  controllers: [InternalController],
})
export class InternalModule {}
