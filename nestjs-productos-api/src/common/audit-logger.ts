/**
 * Semana 11, Paso 6: auditoría de accesos. Una línea JSON por evento, con el mismo formato que
 * los logger.ts de las Prácticas 7 y 10 (timestamp, service, event, correlation_id, status).
 *
 * Nunca se escriben contraseñas, hashes, tokens ni la cabecera Authorization: los campos con esos
 * nombres se descartan aunque alguien los pase por error (ver audit-logger.spec.ts).
 */
export const SERVICIO = 'productos-api-p11';

export type EventoAuditoria =
  | 'auth.login.success'
  | 'auth.login.failed'
  | 'auth.unauthorized'
  | 'auth.forbidden';

export interface EntradaAuditoria {
  correlation_id: string;
  status: 'success' | 'failed' | 'denied';
  [campo: string]: unknown;
}

/** Nombres de campo que jamás se registran (insensible a mayúsculas). */
const CAMPOS_PROHIBIDOS = /pass(word)?|contrase|hash|token|authorization|secret|bearer|jwt/i;

/** Quita los campos sensibles; también descarta valores que parezcan un JWT o un hash bcrypt. */
export function limpiarCampos(campos: Record<string, unknown>): Record<string, unknown> {
  const limpio: Record<string, unknown> = {};
  for (const [clave, valor] of Object.entries(campos)) {
    if (CAMPOS_PROHIBIDOS.test(clave)) continue;
    if (typeof valor === 'string' && pareceSecreto(valor)) continue;
    limpio[clave] = valor;
  }
  return limpio;
}

function pareceSecreto(valor: string): boolean {
  return (
    /^Bearer\s/i.test(valor) ||
    /^eyJ[\w-]*\.[\w-]*\.?[\w-]*$/.test(valor) || // JWT (header.payload.firma)
    /^\$2[aby]\$\d{2}\$/.test(valor) // hash bcrypt
  );
}

/** Escribe una línea JSON en stdout. */
export function auditar(evento: EventoAuditoria, entrada: EntradaAuditoria): void {
  const { correlation_id, status, ...extra } = entrada;
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      service: SERVICIO,
      event: evento,
      correlation_id,
      status,
      ...limpiarCampos(extra),
    }),
  );
}
