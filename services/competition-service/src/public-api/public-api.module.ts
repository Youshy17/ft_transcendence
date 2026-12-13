import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { BracketsModule } from '../brackets/brackets.module.js';
import { TeamsModule } from '../teams/teams.module.js';
import { TournamentsModule } from '../tournaments/tournaments.module.js';
import { ApiKeyGuard } from './api-key.guard.js';
import { ApiKeysController } from './api-keys.controller.js';
import { ApiKeysService } from './api-keys.service.js';
import { ApiKey } from './entities/api-key.entity.js';
import { PublicController } from './public.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([ApiKey]), AuthModule, TournamentsModule, TeamsModule, BracketsModule],
  controllers: [ApiKeysController, PublicController],
  providers: [ApiKeysService, ApiKeyGuard],
})
export class PublicApiModule {}
