import { ArgumentsHost, Catch, HttpStatus, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Response } from 'express';
import { QueryFailedError } from 'typeorm';

/**
 * Codigos SQLSTATE de PostgreSQL causados por datos del cliente:
 * 22003 numeric_value_out_of_range (id > 2147483647, precio > numeric(10,2)),
 * 22P02 invalid_text_representation.
 */
const ERRORES_DEL_CLIENTE = new Set(['22003', '22P02']);

/**
 * P8-08 / P9-09: errores de conexion con PostgreSQL (base caida, red, reinicio del servidor).
 * Codigos de Node (ECONNREFUSED...) y SQLSTATE de clase 08 y 57P0x.
 */
const ERRORES_DE_CONEXION = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  '57P01',
  '57P02',
  '57P03',
  '08000',
  '08001',
  '08003',
  '08006',
]);

function codigoDe(error: unknown): string | undefined {
  if (error instanceof QueryFailedError) {
    return (error.driverError as { code?: string } | undefined)?.code;
  }
  return (error as { code?: string } | null)?.code;
}

export function esErrorDeConexion(error: unknown): boolean {
  const codigo = codigoDe(error);
  if (codigo && ERRORES_DE_CONEXION.has(codigo)) return true;
  const mensaje = error instanceof Error ? error.message : '';
  return /Connection terminated|connection timeout/i.test(mensaje);
}

/**
 * Traduce los errores de la base:
 * - datos del cliente fuera de rango -> 400;
 * - base de datos no disponible -> 503 (antes 500 con la pila en el log);
 * - otros QueryFailedError -> 500 con una sola linea en el log, sin SQL ni parametros (R20).
 * El resto de excepciones (HttpException incluidas) sigue el manejo normal de Nest.
 */
@Catch()
export class ErroresBaseDatosFilter extends BaseExceptionFilter {
  private readonly logger = new Logger('BaseDatos');

  catch(error: unknown, host: ArgumentsHost): void {
    const codigo = codigoDe(error);

    if (esErrorDeConexion(error)) {
      const res = host.switchToHttp().getResponse<Response>();
      this.logger.error(`Base de datos no disponible (${codigo ?? 'sin-codigo'})`);
      res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Base de datos no disponible, intenta de nuevo en unos segundos',
        error: 'Service Unavailable',
      });
      return;
    }

    if (!(error instanceof QueryFailedError)) {
      super.catch(error, host);
      return;
    }

    const res = host.switchToHttp().getResponse<Response>();
    if (codigo && ERRORES_DEL_CLIENTE.has(codigo)) {
      res.status(HttpStatus.BAD_REQUEST).json({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Valor fuera del rango permitido por la base de datos',
        error: 'Bad Request',
      });
      return;
    }

    // Una sola linea en el log, sin SQL ni parametros (fallo recurrente R20).
    this.logger.error(`QueryFailedError ${codigo ?? 'sin-codigo'}: ${error.message}`);
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
    });
  }
}
