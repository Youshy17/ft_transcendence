import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { OptionalAuth } from '../common/decorators/optional-auth.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRole } from '../common/enums/user-role.enum.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { BracketsService } from './brackets.service.js';
import { FixtureQueryDto } from './dto/fixture-query.dto.js';
import { FixtureResultDto } from './dto/fixture-result.dto.js';
import { ScheduleFixtureDto } from './dto/schedule-fixture.dto.js';
import { SetSeedsDto } from './dto/set-seeds.dto.js';
import { FixturesService } from './fixtures.service.js';

/** Running a tournament: seeds and start (admin), bracket, fixtures and standings (everyone). */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class BracketsController {
  constructor(
    private readonly brackets: BracketsService,
    private readonly fixtures: FixturesService,
  ) {}

  @Patch('tournaments/:id/seeds')
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  setSeeds(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetSeedsDto, @CurrentUser() admin: JwtUser) {
    return this.brackets.setSeeds(id, dto, admin);
  }

  // registration_closed -> in_progress, and generates the bracket
  @Post('tournaments/:id/start')
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  @HttpCode(HttpStatus.OK)
  start(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() admin: JwtUser) {
    return this.brackets.start(id, admin);
  }

  @Get('tournaments/:id/bracket')
  @OptionalAuth()
  bracket(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user?: JwtUser) {
    return this.brackets.bracket(id, user);
  }

  // ?round=1 ?status=scheduled
  @Get('tournaments/:id/fixtures')
  @OptionalAuth()
  list(@Param('id', ParseUUIDPipe) id: string, @Query() q: FixtureQueryDto, @CurrentUser() user?: JwtUser) {
    return this.brackets.list(id, q, user);
  }

  // league only
  @Get('tournaments/:id/standings')
  @OptionalAuth()
  standings(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user?: JwtUser) {
    return this.brackets.standings(id, user);
  }

  @Get('fixtures/:id')
  @OptionalAuth()
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.brackets.findOne(id);
  }

  // the tournament's moderators, or an admin (checked in the service)
  @Patch('fixtures/:id/schedule')
  schedule(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ScheduleFixtureDto, @CurrentUser() user: JwtUser) {
    return this.fixtures.schedule(id, dto.scheduledAt, user);
  }

  // development only; an admin, or the organizer of the fixture's tournament
  @Post('fixtures/:id/result')
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  @HttpCode(HttpStatus.OK)
  setResult(@Param('id', ParseUUIDPipe) id: string, @Body() dto: FixtureResultDto, @CurrentUser() admin: JwtUser) {
    return this.fixtures.setResult(id, dto, admin);
  }
}
