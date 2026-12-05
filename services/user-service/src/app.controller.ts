import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get('ping')
  ping() {
    return { pong: true, service: process.env.SERVICE_NAME };
  }
}
