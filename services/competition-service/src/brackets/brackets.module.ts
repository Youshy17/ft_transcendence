import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { MatchEventsConsumer } from '../messaging/consumers/match-events.consumer.js';
import { ModeratorsModule } from '../moderators/moderators.module.js';
import { TournamentsModule } from '../tournaments/tournaments.module.js';
import { BracketsController } from './brackets.controller.js';
import { BracketsService } from './brackets.service.js';
import { Fixture } from './entities/fixture.entity.js';
import { FixturesService } from './fixtures.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Fixture]), AuthModule, ModeratorsModule, TournamentsModule],
  controllers: [BracketsController],
  providers: [BracketsService, FixturesService, MatchEventsConsumer],
  exports: [BracketsService, FixturesService],
})
export class BracketsModule {}
