import { Module } from '@nestjs/common'
import { FriendshipsModule } from '../friendships/friendships.module.js'
import { PlayersModule } from '../players/players.module.js'
import { InternalController } from './internal.controller.js'

@Module({
    imports: [PlayersModule, FriendshipsModule],
    controllers: [InternalController],
})
export class InternalModule {}
