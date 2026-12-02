import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Puerto HTTPS por defecto del Paso 8 (opcional) de la Semana 11. */
export const PUERTO_HTTPS_POR_DEFECTO = 3443;

export interface ResultadoHttps {
  opciones?: { key: Buffer; cert: Buffer };
  /** Explica por qué no se activó TLS cuando se pidió (para registrarlo en una línea). */
  aviso?: string;
}

/**
 * Paso 8: TLS solo si HTTPS_ENABLED=true y existen los dos archivos del certificado.
 * Si falta alguno, la API sigue en HTTP y devuelve un aviso (no se cae ni muestra la pila).
 * En Render no se usa: Render termina TLS en su proxy.
 */
export function opcionesHttps(entorno: NodeJS.ProcessEnv = process.env): ResultadoHttps {
  if (entorno.HTTPS_ENABLED !== 'true') return {};
  const clave = resolve(entorno.TLS_KEY_PATH ?? 'certs/key.pem');
  const certificado = resolve(entorno.TLS_CERT_PATH ?? 'certs/cert.pem');
  const faltan = [clave, certificado].filter((ruta) => !existsSync(ruta));
  if (faltan.length > 0) {
    return { aviso: `HTTPS_ENABLED=true pero no existe ${faltan.join(' ni ')}; la API sigue en HTTP` };
  }
  return { opciones: { key: readFileSync(clave), cert: readFileSync(certificado) } };
}
