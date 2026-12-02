import { BadRequestException, createParamDecorator, ExecutionContext, Injectable, PipeTransform } from '@nestjs/common';

/** Mayor valor de una columna `integer` de PostgreSQL. */
export const ID_MAXIMO = 2147483647;

/**
 * P1-05 / P1-01: el id de la ruta solo admite digitos y debe caber en `integer`.
 * ParseIntPipe aceptaba "1e3" (lo leia como 1000) y dejaba que la base rechazara los ids gigantes.
 */
@Injectable()
export class ParseIdPipe implements PipeTransform<string, number> {
  transform(valor: string): number {
    const id = /^\d{1,10}$/.test(valor) ? Number(valor) : NaN;
    if (!Number.isInteger(id) || id < 1 || id > ID_MAXIMO) {
      throw new BadRequestException(`El id debe ser un entero entre 1 y ${ID_MAXIMO}`);
    }
    return id;
  }
}

/**
 * El ValidationPipe global (transform: true) convierte los parametros de tipo number con `+valor`
 * antes de los pipes del parametro, y "1e3" llegaria como 1000. Este decorador entrega el texto
 * original de `:id` (el ValidationPipe no transforma decoradores propios) y lo valida con ParseIdPipe.
 */
export const IdDeRuta = () =>
  createParamDecorator((_dato: unknown, ctx: ExecutionContext): string =>
    String(ctx.switchToHttp().getRequest<{ params: Record<string, string> }>().params.id),
  )(ParseIdPipe);
