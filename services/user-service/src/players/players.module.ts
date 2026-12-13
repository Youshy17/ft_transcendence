import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { PlayersController } from './players.controller.js'
import { PlayersService } from './players.service.js'
import { PlayerProfile } from './entities/player-profile.entity.js'

@Module({
    imports: [TypeOrmModule.forFeature([PlayerProfile])],
    controllers: [PlayersController],
    providers: [PlayersService],
    exports: [PlayersService],
})
export class PlayersModule {}