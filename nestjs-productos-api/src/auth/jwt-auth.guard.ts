import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Request } from 'express';
import { auditar } from '../common/audit-logger';
import { correlationIdDe } from '../common/correlation-id.middleware';

/** Traduce el motivo de passport-jwt a un código corto para la auditoría (nunca el token). */
export function motivoDe(info: unknown, error: unknown): string {
  const mensaje = (info instanceof Error ? info.message : error instanceof Error ? error.message : '') || '';
  if (/no auth token/i.test(mensaje)) return 'sin_token';
  if (/expired/i.test(mensaje)) return 'token_expirado';
  if (/invalid signature/i.test(mensaje)) return 'firma_invalida';
  if (/invalid algorithm/i.test(mensaje)) return 'algoritmo_no_permitido';
  if (/signature is required/i.test(mensaje)) return 'sin_firma';
  if (/issuer/i.test(mensaje)) return 'emisor_invalido';
  if (/malformed|invalid token|unexpected token/i.test(mensaje)) return 'token_malformado';
  return 'token_invalido';
}

/**
 * Paso 3: exige un JWT válido. Si falla, registra auth.unauthorized con el motivo y responde 401
 * con un mensaje genérico (el cliente no necesita saber si caducó o si la firma no coincide).
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser>(error: unknown, usuario: TUser | false, info: unknown, contexto: ExecutionContext): TUser {
    if (error || !usuario) {
      const req = contexto.switchToHttp().getRequest<Request>();
      auditar('auth.unauthorized', {
        correlation_id: correlationIdDe(req),
        status: 'denied',
        metodo: req.method,
        ruta: req.originalUrl,
        motivo: motivoDe(info, error),
      });
      throw new UnauthorizedException('Token inválido o ausente');
    }
    return usuario;
  }
}
