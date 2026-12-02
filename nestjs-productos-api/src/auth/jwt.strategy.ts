import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { leerConfigJwt } from './auth.config';
import { esRol, UsuarioAutenticado } from './roles';

/**
 * Paso 2: valida firma (solo HS256: `alg: none` o RS256 se rechazan), emisor y caducidad.
 * `validate` solo se llama con un token ya verificado y devuelve lo que queda en request.user.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    const { secreto, emisor } = leerConfigJwt(config);
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: secreto,
      algorithms: ['HS256'],
      issuer: emisor,
      ignoreExpiration: false,
    });
  }

  validate(payload: { sub?: unknown; rol?: unknown }): UsuarioAutenticado {
    // Un token bien firmado pero con un payload inesperado tampoco se acepta.
    if (!Number.isInteger(payload.sub) || !esRol(payload.rol)) {
      throw new UnauthorizedException('Token inválido');
    }
    return { id: payload.sub as number, rol: payload.rol };
  }
}
