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
import { COVER_MAX_BYTES, ImageUpload, imageMissing } from '../images/image-upload.js';
import { CreateTournamentDto } from './dto/create-tournament.dto.js';
import { TournamentQueryDto } from './dto/tournament-query.dto.js';
import { UpdateTournamentDto } from './dto/update-tournament.dto.js';
import { TournamentsService } from './tournaments.service.js';

/**
 * Anyone can browse, guests too. Admins and organizers create tournaments. Each one is run by an admin
 * or by the organizer who created it (checked in the service), and only they can see it as a draft.
 */
@Controller('tournaments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TournamentsController {
  constructor(private readonly tournamentsService: TournamentsService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  create(@CurrentUser('sub') creatorId: string, @Body() dto: CreateTournamentDto) {
    return this.tournamentsService.create(creatorId, dto);
  }

  @Get()
  @OptionalAuth()
  findAll(@Query() query: TournamentQueryDto, @CurrentUser() user?: JwtUser) {
    return this.tournamentsService.findAll(query, user);
  }

  /** Any logged-in user: moderators are often players, so it needs no role. Before :id, or "moderated" would be read as an id. */
  @Get('moderated')
  findModerated(@Query() query: TournamentQueryDto, @CurrentUser() user: JwtUser) {
    return this.tournamentsService.findModerated(query, user);
  }

  @Get(':id')
  @OptionalAuth()
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user?: JwtUser) {
    return this.tournamentsService.findOne(id, user);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTournamentDto,
    @CurrentUser() user: JwtUser,
  ) {
    return this.tournamentsService.update(id, dto, user);
  }

  /** multipart form data, the picture in a field named "file" */
  @Put(':id/cover')
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  @UseInterceptors(new ImageUpload(COVER_MAX_BYTES))
  setCover(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser, @UploadedFile() file?: { buffer: Buffer }) {
    if (!file) throw imageMissing();
    return this.tournamentsService.setCover(id, user, file.buffer);
  }

  @Delete(':id/cover')
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeCover(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser) {
    await this.tournamentsService.setCover(id, user, null);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser) {
    return this.tournamentsService.remove(id, user);
  }

  // draft -> registration_open
  @Post(':id/open')
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  @HttpCode(HttpStatus.OK)
  open(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() admin: JwtUser) {
    return this.tournamentsService.open(id, admin);
  }

  // registration_open -> registration_closed
  @Post(':id/close-registration')
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  @HttpCode(HttpStatus.OK)
  closeRegistration(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() admin: JwtUser) {
    return this.tournamentsService.closeRegistration(id, admin);
  }

  @Post(':id/cancel')
  @Roles(UserRole.ADMIN, UserRole.ORGANIZER)
  @HttpCode(HttpStatus.OK)
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() admin: JwtUser) {
    return this.tournamentsService.cancel(id, admin);
  }
}
