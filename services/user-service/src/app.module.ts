import { TypeOrmModule } from '@nestjs/typeorm'
import { Module } from '@nestjs/common';
import { UsersModule } from './users/users.module.js'
import { PlayersModule } from './players/players.module.js'
import { AuthModule } from './auth/auth.module.js'
import { FriendshipsModule } from './friendships/friendships.module.js'

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: 'localhost',
      port: 5433,
      username: 'userpostgres',
      password: '123456',
      database: 'mydb',
      autoLoadEntities: true,
      synchronize: true,
    }),
    AuthModule,
    UsersModule,
    PlayersModule,
    FriendshipsModule,
  ],
})
export class AppModule {}
