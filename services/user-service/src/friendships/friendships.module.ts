import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { FriendshipsController } from './friendships.controller.js'
import { FriendshipsService } from './friendships.service.js'
import { ChatClient } from '../integrations/chat-client.service.js'
import { Friendship } from './entities/friendship.entity.js'

@Module({
    imports: [TypeOrmModule.forFeature([Friendship])],
    controllers: [FriendshipsController],
    providers: [FriendshipsService, ChatClient],
    exports: [FriendshipsService],   // used by /internal
})
export class FriendshipsModule {}