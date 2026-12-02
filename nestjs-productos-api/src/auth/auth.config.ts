import type { ConfigService } from '@nestjs/config';

/** Longitud mínima del secreto HS256 (256 bits = 32 bytes). */
export const LONGITUD_MINIMA_SECRETO = 32;
/** Emisor por defecto; en Render se fija con JWT_ISSUER. Kong lo usa como key del consumidor. */
export const EMISOR_POR_DEFECTO = 'productos-api-p11';
/** Costo de bcrypt en producción y desarrollo (≥ 10, como pide la guía). */
export const COSTO_BCRYPT = 12;

/**
 * Solo con NODE_ENV=test se acepta BCRYPT_COST (mínimo 4) para que las pruebas no agoten la CPU y
 * la memoria de un equipo modesto. En cualquier otro entorno la variable se ignora y se usa 12.
 */
export function costoBcrypt(entorno: NodeJS.ProcessEnv = process.env): number {
  const pedido = Number(entorno.BCRYPT_COST);
  if (entorno.NODE_ENV === 'test' && Number.isInteger(pedido) && pedido >= 4 && pedido <= COSTO_BCRYPT) {
    return pedido;
  }
  return COSTO_BCRYPT;
}

export interface ConfigJwt {
  secreto: string;
  emisor: string;
}

export interface ConfigUsuarios {
  passwordAdmin: string;
  passwordViewer: string;
}

/**
 * JWT_SECRET sin valor por defecto: si falta o es corto, la app no arranca. Un secreto por defecto
 * en el código permitiría firmar tokens a cualquiera que lea el repositorio.
 */
export function leerConfigJwt(config: Pick<ConfigService, 'get'>): ConfigJwt {
  const secreto = config.get<string>('JWT_SECRET');
  if (!secreto) {
    throw new Error('Falta la variable de entorno JWT_SECRET (ver .env.example)');
  }
  if (secreto.length < LONGITUD_MINIMA_SECRETO) {
    throw new Error(`JWT_SECRET debe tener al menos ${LONGITUD_MINIMA_SECRETO} caracteres`);
  }
  return { secreto, emisor: config.get<string>('JWT_ISSUER') || EMISOR_POR_DEFECTO };
}

/** Las contraseñas de los usuarios de prueba solo llegan por variables de entorno. */
export function leerConfigUsuarios(config: Pick<ConfigService, 'get'>): ConfigUsuarios {
  const passwordAdmin = config.get<string>('ADMIN_PASSWORD');
  const passwordViewer = config.get<string>('VIEWER_PASSWORD');
  const faltantes = [
    ...(passwordAdmin ? [] : ['ADMIN_PASSWORD']),
    ...(passwordViewer ? [] : ['VIEWER_PASSWORD']),
  ];
  if (faltantes.length > 0) {
    throw new Error(`Faltan las variables de entorno ${faltantes.join(', ')} (ver .env.example)`);
  }
  return { passwordAdmin: passwordAdmin as string, passwordViewer: passwordViewer as string };
}
