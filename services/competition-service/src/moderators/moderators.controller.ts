import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRole } from '../common/enums/user-role.enum.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { AddModeratorDto } from './dto/add-moderator.dto.js';
import { ModeratorsService } from './moderators.service.js';

@Controller('tournaments/:tournamentId/moderators')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.ORGANIZER)
export class ModeratorsController {
  constructor(private readonly moderators: ModeratorsService) {}

  @Get()
  list(@Param('tournamentId', ParseUUIDPipe) tournamentId: string, @CurrentUser() admin: JwtUser) {
    return this.moderators.list(tournamentId, admin);
  }

  @Post()
  add(
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
    @CurrentUser() admin: JwtUser,
    @Body() dto: AddModeratorDto,
  ) {
    return this.moderators.add(tournamentId, dto.userId, admin);
  }

  @Delete(':userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() admin: JwtUser,
  ) {
    return this.moderators.remove(tournamentId, userId, admin);
  }
}

/** Open to every logged-in user: moderators are often players too, so it can't need a role. */
@Controller('tournaments/:tournamentId/moderators/me')
@UseGuards(JwtAuthGuard)
export class MyModerationController {
  constructor(private readonly moderators: ModeratorsService) {}

  @Get()
  isModerator(@Param('tournamentId', ParseUUIDPipe) tournamentId: string, @CurrentUser() user: JwtUser) {
    return this.moderators.isListedModerator(tournamentId, user);
  }
}
