import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { auditar } from '../common/audit-logger';
import { correlationIdDe } from '../common/correlation-id.middleware';
import { CLAVE_ROLES, Rol, UsuarioAutenticado } from './roles';

/**
 * Paso 5: autorización por rol. Debe ir DESPUÉS de JwtAuthGuard
 * (@UseGuards(JwtAuthGuard, RolesGuard)), porque lee request.user, que deja la estrategia JWT.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(contexto: ExecutionContext): boolean {
    // Un @Roles del método tiene prioridad sobre uno del controlador.
    const requeridos = this.reflector.getAllAndOverride<Rol[] | undefined>(CLAVE_ROLES, [
      contexto.getHandler(),
      contexto.getClass(),
    ]);
    if (!requeridos || requeridos.length === 0) return true;

    const req = contexto.switchToHttp().getRequest<Request & { user?: UsuarioAutenticado }>();
    const usuario = req.user;
    if (usuario && requeridos.includes(usuario.rol)) return true;

    auditar('auth.forbidden', {
      correlation_id: correlationIdDe(req),
      status: 'denied',
      metodo: req.method,
      ruta: req.originalUrl,
      usuario_id: usuario?.id ?? null,
      rol: usuario?.rol ?? null,
      roles_requeridos: requeridos,
      // Sin usuario significa que el guard se ejecutó antes que JwtAuthGuard (orden incorrecto).
      motivo: usuario ? 'rol_insuficiente' : 'sin_usuario_autenticado',
    });
    throw new ForbiddenException('No tienes permiso para esta operación');
  }
}
