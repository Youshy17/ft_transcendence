import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { CreateInviteDto } from './dto/create-invite.dto.js';
import { CreateJoinRequestDto } from './dto/create-join-request.dto.js';
import { RequestQueryDto } from './dto/request-query.dto.js';
import { RequestsService } from './requests.service.js';

/** invites (leader -> player) and join requests (player -> team) */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class RequestsController {
  constructor(private readonly requestsService: RequestsService) {}

  @Post('teams/:id/invites')
  invite(
    @Param('id', ParseUUIDPipe) teamId: string,
    @CurrentUser() user: JwtUser,
    @Body() dto: CreateInviteDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.requestsService.invite(teamId, user, dto, auth);
  }

  @Post('teams/:id/join-requests')
  requestToJoin(
    @Param('id', ParseUUIDPipe) teamId: string,
    @CurrentUser() user: JwtUser,
    @Body() dto: CreateJoinRequestDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.requestsService.requestToJoin(teamId, user, dto, auth);
  }

  // leader view: ?status=pending&type=join
  @Get('teams/:id/requests')
  listForTeam(@Param('id', ParseUUIDPipe) teamId: string, @CurrentUser() user: JwtUser, @Query() q: RequestQueryDto) {
    return this.requestsService.listForTeam(teamId, user, q);
  }

  // player view: invites I received + join requests I sent
  @Get('requests/mine')
  listMine(@CurrentUser() user: JwtUser, @Query() q: RequestQueryDto) {
    return this.requestsService.listMine(user, q);
  }

  @Post('requests/:id/accept')
  @HttpCode(HttpStatus.OK)
  accept(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser) {
    return this.requestsService.accept(id, user);
  }

  @Post('requests/:id/reject')
  @HttpCode(HttpStatus.OK)
  reject(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser) {
    return this.requestsService.reject(id, user);
  }

  @Post('requests/:id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: JwtUser) {
    return this.requestsService.cancel(id, user);
  }
}
