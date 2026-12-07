import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { auditar } from '../common/audit-logger';
import { correlationIdDe } from '../common/correlation-id.middleware';

/** Intentos de login permitidos por IP y por minuto (P11-03). */
export const LIMITE_LOGIN_POR_DEFECTO = 10;
const VENTANA_MS = 60_000;
/** Por encima de este número de IPs se purgan las ventanas vencidas (la memoria no crece sin límite). */
const MAXIMO_IPS = 10_000;

export const MENSAJE_DEMASIADOS_INTENTOS =
  'Demasiados intentos de inicio de sesión; espera un minuto e inténtalo de nuevo';

interface Ventana {
  inicio: number;
  intentos: number;
}

const ventanas = new Map<string, Ventana>();

/** Solo para las pruebas. */
export function reiniciarLimiteLogin(): void {
  ventanas.clear();
}

export function limiteLogin(entorno: NodeJS.ProcessEnv = process.env): number {
  const valor = Number(entorno.LOGIN_LIMITE_POR_MINUTO);
  return Number.isInteger(valor) && valor > 0 ? valor : LIMITE_LOGIN_POR_DEFECTO;
}

/**
 * IP del cliente. En Render todo pasa por Cloudflare, que fija CF-Connecting-IP con la IP real
 * (y rechaza a un cliente que intente enviarla). Fuera de Render se usa la IP de la conexión.
 */
export function ipDelCliente(req: Request): string {
  const cabecera = req.headers['cf-connecting-ip'];
  const cf = Array.isArray(cabecera) ? cabecera[0] : cabecera;
  return (cf && cf.trim()) || req.ip || req.socket?.remoteAddress || 'desconocida';
}

/**
 * P11-03: el límite de intentos del login no puede depender solo de Kong, porque la URL de la API
 * en Render es pública y se puede llamar sin pasar por el gateway. Ventana fija de 1 minuto por IP.
 */
@Injectable()
export class LimiteLoginGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const ahora = Date.now();
    const ip = ipDelCliente(req);

    if (ventanas.size > MAXIMO_IPS) {
      for (const [clave, v] of ventanas) if (ahora - v.inicio >= VENTANA_MS) ventanas.delete(clave);
    }

    let ventana = ventanas.get(ip);
    if (!ventana || ahora - ventana.inicio >= VENTANA_MS) {
      ventana = { inicio: ahora, intentos: 0 };
      ventanas.set(ip, ventana);
    }
    ventana.intentos += 1;
    if (ventana.intentos <= limiteLogin()) return true;

    const segundos = Math.max(1, Math.ceil((ventana.inicio + VENTANA_MS - ahora) / 1000));
    http.getResponse<Response>().setHeader('Retry-After', String(segundos));
    auditar('auth.login.failed', {
      correlation_id: correlationIdDe(req),
      status: 'denied',
      motivo: 'limite_intentos',
      intentos_en_ventana: ventana.intentos,
    });
    throw new HttpException(MENSAJE_DEMASIADOS_INTENTOS, HttpStatus.TOO_MANY_REQUESTS);
  }
}
