import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { FriendshipsController } from './friendships.controller.js'
import { FriendshipsService } from './friendships.service.js'
import { Friendship } from './entities/friendship.entity.js'
import { PresenceModule } from '../presence/presence.module.js'

@Module({
    imports: [TypeOrmModule.forFeature([Friendship]), PresenceModule],
    controllers: [FriendshipsController],
    providers: [FriendshipsService],
    exports: [FriendshipsService],   // used by /internal
})
export class FriendshipsModule {}