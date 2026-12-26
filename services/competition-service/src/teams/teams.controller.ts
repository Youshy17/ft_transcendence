import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { OptionalAuth } from '../common/decorators/optional-auth.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRole } from '../common/enums/user-role.enum.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { ImageUpload, imageMissing, LOGO_MAX_BYTES } from '../images/image-upload.js';
import { CreateTeamDto } from './dto/create-team.dto.js';
import { RejectTeamDto } from './dto/reject-team.dto.js';
import { TeamQueryDto } from './dto/team-query.dto.js';
import { UpdateTeamDto } from './dto/update-team.dto.js';
import { TeamsService } from './teams.service.js';

/**
 * Teams live inside one tournament. The player who creates a team is its leader.
 * Status: forming -> (submit) pending -> (admin) approved | rejected; withdraw -> forming.
 */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Post('tournaments/:tournamentId/teams')
  create(
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
    @CurrentUser() user: JwtUser,
    @Body() dto: CreateTeamDto,
  ) {
    return this.teamsService.create(tournamentId, user, dto);
  }

  // ?status=forming|pending|approved|rejected  ?hasSpace=true  ?search=  ?page= ?limit=
  @Get('tournaments/:tournamentId/teams')
  @OptionalAuth()
  list(
    @Param('tournamentId', ParseUUIDPipe) tournamentId: string,
    @Query() query: TeamQueryDto,
    @CurrentUser() user?: JwtUser,
  ) {
    return this.teamsService.list(tournamentId, query, user);
  }

  // must stay above 'teams/:id'
  @Get('teams/mine')
  findMine(@CurrentUser() user: JwtUser) {
    return this.teamsService.findMine(user);
  }

  @Get('teams/:id')
  @OptionalAuth()
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user?: JwtUser) {
    return this.teamsService.findOne(id, user);
  }

  @Patch('teams/:id')
  update(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser, @Body() dto: UpdateTeamDto) {
    return this.teamsService.update(id, user, dto);
  }

  /** multipart form data, the picture in a field named "file" */
  @Put('teams/:id/logo')
  @UseInterceptors(new ImageUpload(LOGO_MAX_BYTES))
  setLogo(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser, @UploadedFile() file?: { buffer: Buffer }) {
    if (!file) throw imageMissing();
    return this.teamsService.setLogo(id, user, file.buffer);
  }

  @Delete('teams/:id/logo')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeLogo(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser) {
    await this.teamsService.setLogo(id, user, null);
  }

  @Delete('teams/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  disband(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser) {
    return this.teamsService.disband(id, user);
  }

  @Post('teams/:id/submit')
  @HttpCode(HttpStatus.OK)
  submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser) {
    return this.teamsService.submit(id, user);
  }

  @Post('teams/:id/withdraw')
  @HttpCode(HttpStatus.OK)
  withdraw(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser) {
    return this.teamsService.withdraw(id, user);
  }

  // an admin, or the organizer of the team's tournament (checked in the service)
  @Post('teams/:id/approve')
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  @HttpCode(HttpStatus.OK)
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser) {
    return this.teamsService.approve(id, user);
  }

  @Post('teams/:id/reject')
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  @HttpCode(HttpStatus.OK)
  reject(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser, @Body() dto: RejectTeamDto) {
    return this.teamsService.reject(id, user, dto.reason);
  }

  // leader removes a member, or a member removes themself (= leave)
  @Delete('teams/:id/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: JwtUser,
  ) {
    return this.teamsService.removeMember(id, userId, user);
  }
}
