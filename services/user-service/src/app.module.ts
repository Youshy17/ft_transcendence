import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { openDatabase } from './database/open-database.js';
import { renameRoles } from './database/rename-roles.js';
import { MIGRATIONS } from './migrations/index.js';
import { UsersModule } from './users/users.module.js';
import { PlayersModule } from './players/players.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AvatarsModule } from './avatars/avatars.module.js';
import { FriendshipsModule } from './friendships/friendships.module.js';
import { InternalModule } from './internal/internal.module.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { PresenceModule } from './presence/presence.module.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: async () => {
        await renameRoles(process.env.DATABASE_URL);
        return {
          type: 'postgres' as const,
          url: process.env.DATABASE_URL,
          uuidExtension: 'pgcrypto' as const,
          autoLoadEntities: true,
          synchronize: false, // tables change only through src/migrations, run by openDatabase at every start
          migrations: MIGRATIONS,
        };
      },
      dataSourceFactory: (options) => openDatabase(options!, 'users'),
    }),
    AuthModule,
    MessagingModule,
    AvatarsModule,
    PresenceModule,
    PlayersModule,
    FriendshipsModule,
    InternalModule,
    UsersModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
