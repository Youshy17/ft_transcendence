import { readFileSync } from 'node:fs';
import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtUser } from '../common/interfaces/jwt-user.interface.js';
import { knownRoles } from '../common/roles.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: readFileSync(process.env.JWT_PUBLIC_KEY_PATH ?? 'keys/public.pem'),
      algorithms: ['RS256'],
      issuer: 'auth-service',
      ignoreExpiration: false,
    });
  }

  /** roles come from the "roles" array in the token; unknown ones are dropped */
  validate({ role: _old, ...payload }: Record<string, unknown>): JwtUser {
    return { ...payload, roles: knownRoles(payload.roles) } as JwtUser;
  }
}
