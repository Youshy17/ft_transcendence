import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { TopQueryDto } from '../common/dto/top-query.dto.js';
import { TeamBoardQuery } from '../teams/dto.js';
import { TournamentsService } from './tournaments.service.js';

@Controller('tournaments/:id')
export class TournamentsController {
  constructor(private readonly tournaments: TournamentsService) {}

  @Get()
  summary(@Param('id', ParseUUIDPipe) id: string) {
    return this.tournaments.summary(id);
  }

  @Get('teams')
  teams(@Param('id', ParseUUIDPipe) id: string, @Query() query: TeamBoardQuery) {
    return this.tournaments.teamBoard(id, query);
  }

  @Get('top-scorers')
  topScorers(@Param('id', ParseUUIDPipe) id: string, @Query() { limit }: TopQueryDto) {
    return this.tournaments.topScorers(id, limit);
  }

  @Get('top-assists')
  topAssists(@Param('id', ParseUUIDPipe) id: string, @Query() { limit }: TopQueryDto) {
    return this.tournaments.topAssists(id, limit);
  }

  @Get('discipline')
  discipline(@Param('id', ParseUUIDPipe) id: string, @Query() { limit }: TopQueryDto) {
    return this.tournaments.discipline(id, limit);
  }
}
