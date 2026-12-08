import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { AuthModule } from './auth/auth.module.js';
import { MessagingModule } from './messaging/messaging.module.js';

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
    MessagingModule,
    
  ],
  controllers: [AppController],
})
export class AppModule {}
