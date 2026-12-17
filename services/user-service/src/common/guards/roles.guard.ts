import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import { UserRole } from '../enums/user-role.enum.js';
import { forbidden } from '../errors.js';
import type { JwtUser } from '../interfaces/jwt-user.interface.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!required) return true;

    const user: JwtUser | undefined = ctx.switchToHttp().getRequest().user;
    if (user?.roles.some((role) => required.includes(role))) return true;
    throw forbidden('forbidden', `This needs the role: ${required.join(' or ')}.`, { required });
  }
}
