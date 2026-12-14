import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { PlayerBoardQuery, PlayerQuery } from './dto.js';
import { PlayersService } from './players.service.js';

@Controller('players')
export class PlayersController {
  constructor(private readonly players: PlayersService) {}

  @Get()
  board(@Query() query: PlayerBoardQuery) {
    return this.players.board(query);
  }

  @Get(':userId')
  findOne(@Param('userId', ParseUUIDPipe) userId: string, @Query() query: PlayerQuery) {
    return this.players.findOne(userId, query.tournamentId);
  }
}
