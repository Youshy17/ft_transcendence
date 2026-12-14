import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { TeamsService } from './teams.service.js';

@Controller('teams')
export class TeamsController {
  constructor(private readonly teams: TeamsService) {}

  @Get(':teamId')
  findOne(@Param('teamId', ParseUUIDPipe) teamId: string) {
    return this.teams.findOne(teamId);
  }
}
