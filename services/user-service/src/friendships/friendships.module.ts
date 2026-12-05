import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { FriendshipsController } from './friendships.controller.js'
import { FriendshipsService } from './friendships.service.js'
import { Friendship } from './entities/friendship.entity.js'
import { User } from '../users/entities/users.entity.js'

@Module({
    imports: [TypeOrmModule.forFeature([Friendship, User])],
    controllers: [FriendshipsController],
    providers: [FriendshipsService],
    exports: [FriendshipsService],   // the online status feature will need it later
})
export class FriendshipsModule {}