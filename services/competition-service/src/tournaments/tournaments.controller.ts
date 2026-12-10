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
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { OptionalAuth } from '../common/decorators/optional-auth.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRole } from '../common/enums/user-role.enum.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { CreateTournamentDto } from './dto/create-tournament.dto.js';
import { TournamentQueryDto } from './dto/tournament-query.dto.js';
import { UpdateTournamentDto } from './dto/update-tournament.dto.js';
import { TournamentsService } from './tournaments.service.js';

/** Everyone can browse, guests included (drafts: admins only); only admins create and manage. */
@Controller('tournaments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TournamentsController {
  constructor(private readonly tournamentsService: TournamentsService) {}

  @Post()
  @Roles(UserRole.ADMIN)
  create(@CurrentUser('sub') adminId: string, @Body() dto: CreateTournamentDto) {
    return this.tournamentsService.create(adminId, dto);
  }

  @Get()
  @OptionalAuth()
  findAll(@Query() query: TournamentQueryDto, @CurrentUser() user?: JwtUser) {
    return this.tournamentsService.findAll(query, user);
  }

  @Get(':id')
  @OptionalAuth()
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user?: JwtUser) {
    return this.tournamentsService.findOne(id, user);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTournamentDto,
    @CurrentUser('sub') adminId: string,
  ) {
    return this.tournamentsService.update(id, dto, adminId);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') adminId: string) {
    return this.tournamentsService.remove(id, adminId);
  }

  // draft -> registration_open
  @Post(':id/open')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  open(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() admin: JwtUser) {
    return this.tournamentsService.open(id, admin);
  }

  // registration_open -> registration_closed
  @Post(':id/close-registration')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  closeRegistration(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() admin: JwtUser) {
    return this.tournamentsService.closeRegistration(id, admin);
  }

  @Post(':id/cancel')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() admin: JwtUser) {
    return this.tournamentsService.cancel(id, admin);
  }
}
