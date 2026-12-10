import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { BracketsService } from '../brackets/brackets.service.js';
import { TeamStatus } from '../teams/entities/team.entity.js';
import { TeamsService } from '../teams/teams.service.js';
import { CreateTournamentDto } from '../tournaments/dto/create-tournament.dto.js';
import { TournamentQueryDto } from '../tournaments/dto/tournament-query.dto.js';
import { TournamentsService } from '../tournaments/tournaments.service.js';
import { ApiKeyGuard, CurrentApiKey, NeedsScope } from './api-key.guard.js';
import { PublicPageDto, PublicTournamentQueryDto } from './dto/public-query.dto.js';
import { ErrorDto, PublicTeamPageDto, StandingRowDto, TournamentDto, TournamentPageDto } from './dto/public-responses.dto.js';
import { ApiKey, ApiScope } from './entities/api-key.entity.js';

/** Programs outside the platform, with an API key. Reads see what a guest sees: never a draft. */
@ApiTags('tournaments')
@ApiSecurity('api-key')
@ApiUnauthorizedResponse({ type: ErrorDto, description: 'invalid_api_key: missing, unknown or revoked key' })
@ApiTooManyRequestsResponse({ type: ErrorDto, description: 'rate_limited: wait for the number of seconds in Retry-After' })
@Controller('public/tournaments')
@UseGuards(ApiKeyGuard)
export class PublicController {
  constructor(
    private readonly tournaments: TournamentsService,
    private readonly teams: TeamsService,
    private readonly brackets: BracketsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List tournaments', description: 'Scope: read. Drafts are never listed.' })
  list(@Query() q: PublicTournamentQueryDto): Promise<TournamentPageDto> {
    return this.tournaments.findAll(Object.assign(new TournamentQueryDto(), q));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Read one tournament', description: 'Scope: read.' })
  @ApiNotFoundResponse({ type: ErrorDto, description: 'tournament_not_found' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<TournamentDto> {
    return this.tournaments.findOne(id);
  }

  @Post()
  @NeedsScope(ApiScope.WRITE)
  @ApiOperation({ summary: 'Create a tournament', description: 'Scope: write. It starts as a draft; an admin opens it on the platform.' })
  @ApiBadRequestResponse({ type: ErrorDto, description: 'invalid_input, with details.fields' })
  @ApiForbiddenResponse({ type: ErrorDto, description: 'insufficient_scope' })
  @ApiUnprocessableEntityResponse({ type: ErrorDto, description: 'invalid_range, invalid_dates, invalid_legs or invalid_points' })
  create(@CurrentApiKey() key: ApiKey, @Body() dto: CreateTournamentDto): Promise<TournamentDto> {
    return this.tournaments.create(key.createdById, dto);
  }

  @Put(':id')
  @NeedsScope(ApiScope.WRITE)
  @ApiOperation({ summary: 'Replace a draft', description: 'Scope: write. Optional fields you leave out go back to their default.' })
  @ApiBadRequestResponse({ type: ErrorDto, description: 'invalid_input, with details.fields' })
  @ApiForbiddenResponse({ type: ErrorDto, description: 'insufficient_scope' })
  @ApiNotFoundResponse({ type: ErrorDto, description: 'tournament_not_found' })
  @ApiConflictResponse({ type: ErrorDto, description: 'tournament_not_draft' })
  @ApiUnprocessableEntityResponse({ type: ErrorDto, description: 'invalid_range, invalid_dates, invalid_legs or invalid_points' })
  replace(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentApiKey() key: ApiKey,
    @Body() dto: CreateTournamentDto,
  ): Promise<TournamentDto> {
    return this.tournaments.replace(id, dto, key.createdById);
  }

  @Delete(':id')
  @NeedsScope(ApiScope.WRITE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a draft', description: 'Scope: write.' })
  @ApiForbiddenResponse({ type: ErrorDto, description: 'insufficient_scope' })
  @ApiNotFoundResponse({ type: ErrorDto, description: 'tournament_not_found' })
  @ApiConflictResponse({ type: ErrorDto, description: 'tournament_not_draft' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentApiKey() key: ApiKey): Promise<void> {
    return this.tournaments.remove(id, key.createdById);
  }

  @Get(':id/teams')
  @ApiOperation({ summary: 'List the approved teams', description: 'Scope: read.' })
  @ApiNotFoundResponse({ type: ErrorDto, description: 'tournament_not_found' })
  async listTeams(@Param('id', ParseUUIDPipe) id: string, @Query() q: PublicPageDto): Promise<PublicTeamPageDto> {
    const res = await this.teams.list(id, { ...q, status: TeamStatus.APPROVED });
    return {
      ...res,
      items: res.items.map((t) => ({
        id: t.id,
        tournamentId: t.tournamentId,
        name: t.name,
        shortName: t.shortName,
        logoUrl: t.logoUrl,
        leaderId: t.leaderId,
        captainId: t.captainId,
        seed: t.seed,
        memberCount: t.memberCount,
      })),
    };
  }

  @Get(':id/standings')
  @ApiOperation({ summary: 'League table', description: 'Scope: read. Round robin tournaments only.' })
  @ApiNotFoundResponse({ type: ErrorDto, description: 'tournament_not_found' })
  @ApiConflictResponse({ type: ErrorDto, description: 'not_a_league' })
  standings(@Param('id', ParseUUIDPipe) id: string): Promise<StandingRowDto[]> {
    return this.brackets.standings(id);
  }
}
