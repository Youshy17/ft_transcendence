import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { UsersModule } from './users/users.module.js';
import { PlayersModule } from './players/players.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AvatarsModule } from './avatars/avatars.module.js';
import { FriendshipsModule } from './friendships/friendships.module.js';
import { InternalModule } from './internal/internal.module.js';
import { MessagingModule } from './messaging/messaging.module.js';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      uuidExtension: 'pgcrypto',
      autoLoadEntities: true,
      // development only: production needs migrations (platform contracts)
      synchronize: process.env.NODE_ENV !== 'production',
    }),
    AuthModule,
    MessagingModule,
    AvatarsModule,
    PlayersModule,
    FriendshipsModule,
    InternalModule,
    UsersModule,   // keep last: its GET /:id would catch other routes
  ],
  controllers: [AppController],
})
export class AppModule {}
