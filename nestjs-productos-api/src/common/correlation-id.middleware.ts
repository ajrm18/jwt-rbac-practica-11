import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const CABECERA_CORRELACION = 'x-correlation-id';

/** Un id entrante solo se acepta si es corto y sin caracteres raros (evita inyectar texto en los logs). */
const ID_VALIDO = /^[\w.:-]{1,100}$/;

export function generarCorrelationId(): string {
  return `cid-${randomUUID()}`;
}

/** Devuelve el correlation id de la petición (lo deja el middleware). */
export function correlationIdDe(req: { headers: Record<string, unknown> }): string {
  const valor = req.headers[CABECERA_CORRELACION];
  return typeof valor === 'string' ? valor : 'sin-correlation-id';
}

/**
 * Semana 8: log de trazabilidad. Semana 11: si la petición no trae X-Correlation-Id (o trae uno
 * inválido) se genera `cid-<uuid>`; el valor se guarda en la petición para la auditoría y se
 * devuelve en la respuesta.
 */
@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  private readonly logger = new Logger('CorrelationId');

  use(req: Request, res: Response, next: NextFunction): void {
    const entrante = req.headers[CABECERA_CORRELACION];
    const id = typeof entrante === 'string' && ID_VALIDO.test(entrante) ? entrante : generarCorrelationId();
    req.headers[CABECERA_CORRELACION] = id;
    res.setHeader('X-Correlation-Id', id);
    this.logger.log(`${req.method} ${req.originalUrl} X-Correlation-Id=${id}`);
    next();
  }
}
