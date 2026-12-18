import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  // GET <ROUTE_PREFIX>/ping  -> proves Caddy -> service routing works
  @Get('ping')
  ping() {
    return { pong: true, service: process.env.SERVICE_NAME };
  }
}
