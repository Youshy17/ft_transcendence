import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { UsersModule } from './users/users.module.js';
import { PlayersModule } from './players/players.module.js';
import { AuthModule } from './auth/auth.module.js';
import { FriendshipsModule } from './friendships/friendships.module.js';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      uuidExtension: 'pgcrypto',
      autoLoadEntities: true,
      synchronize: true,
    }),
    AuthModule,
    PlayersModule,
    FriendshipsModule,
    UsersModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
