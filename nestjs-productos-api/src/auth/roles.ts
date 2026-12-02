import { SetMetadata } from '@nestjs/common';

export const ROLES = ['admin', 'viewer'] as const;
export type Rol = (typeof ROLES)[number];

export function esRol(valor: unknown): valor is Rol {
  return typeof valor === 'string' && (ROLES as readonly string[]).includes(valor);
}

/** Usuario autenticado que JwtStrategy deja en request.user. */
export interface UsuarioAutenticado {
  id: number;
  rol: Rol;
}

/** Payload del JWT. `iss` y `exp` los añade JwtService con las opciones del módulo. */
export interface PayloadJwt {
  sub: number;
  rol: Rol;
}

export const CLAVE_ROLES = 'roles';

/** Paso 5: roles permitidos en un handler o en un controlador. */
export const Roles = (...roles: Rol[]) => SetMetadata(CLAVE_ROLES, roles);
