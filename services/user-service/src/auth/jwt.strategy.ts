import { readFileSync } from 'node:fs';
import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { isUUID } from 'class-validator';
import { DataSource } from 'typeorm';
import { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { savedRoles } from '../common/roles.js';
import { User } from '../users/entities/users.entity.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(private readonly dataSource: DataSource) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: readFileSync(process.env.JWT_PUBLIC_KEY_PATH ?? 'keys/public.pem'),
      algorithms: ['RS256'],
      issuer: 'auth-service',
      ignoreExpiration: false,
    });
  }

  /**
   * user-service owns the roles, so it never trusts the token's "roles" claim: that is only a copy,
   * which can be old. A request runs with the roles saved in the caller's profile.
   * A token without a UUID "sub" is refused (401).
   */
  async validate(payload: { sub?: unknown; email: string }): Promise<JwtUser | null> {
    if (typeof payload.sub !== 'string' || !isUUID(payload.sub)) return null;
    const profile = await this.dataSource.getRepository(User).findOne({
      where: { id: payload.sub },
      select: { id: true, isActive: true, roles: true },
    });
    return { sub: payload.sub, email: payload.email, roles: savedRoles(profile) };
  }
}
