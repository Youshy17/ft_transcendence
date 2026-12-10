import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { PlayersController } from './players.controller.js'
import { PlayersService } from './players.service.js'
import { PlayerProfile } from './entities/player-profile.entity.js'
import { PlayerStats } from './entities/player-stats.entity.js'
import { User } from '../users/entities/users.entity.js'
import { IntegrationsModule } from '../integrations/integrations.module.js'

@Module({
    imports: [TypeOrmModule.forFeature([PlayerProfile, PlayerStats, User]), IntegrationsModule],
    controllers: [PlayersController],
    providers: [PlayersService],
    exports: [PlayersService],
})
export class PlayersModule {}