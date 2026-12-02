import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { CorrelationIdMiddleware, correlationIdDe } from './correlation-id.middleware';

describe('CorrelationIdMiddleware (Semana 8, generador en la Semana 11)', () => {
  const middleware = new CorrelationIdMiddleware();
  let log: jest.SpyInstance;

  beforeEach(() => {
    log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => log.mockRestore());

  const ejecutar = (headers: Record<string, string>) => {
    const next = jest.fn() as unknown as NextFunction;
    const req = { method: 'GET', originalUrl: '/api/v1/productos/1', headers } as unknown as Request;
    const cabeceras: Record<string, string> = {};
    const res = { setHeader: (k: string, v: string) => (cabeceras[k] = v) } as unknown as Response;
    middleware.use(req, res, next);
    return { next, req, cabeceras };
  };

  it('respeta el X-Correlation-Id entrante (por ejemplo, el de Kong) y lo devuelve', () => {
    const { next, req, cabeceras } = ejecutar({ 'x-correlation-id': 'kong-123' });
    expect(log).toHaveBeenCalledWith('GET /api/v1/productos/1 X-Correlation-Id=kong-123');
    expect(correlationIdDe(req as never)).toBe('kong-123');
    expect(cabeceras['X-Correlation-Id']).toBe('kong-123');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('sin cabecera genera cid-<uuid>', () => {
    const { req, cabeceras } = ejecutar({});
    expect(correlationIdDe(req as never)).toMatch(/^cid-[0-9a-f-]{36}$/);
    expect(cabeceras['X-Correlation-Id']).toBe(correlationIdDe(req as never));
  });

  it('un valor con caracteres no permitidos se reemplaza por uno generado', () => {
    const { req } = ejecutar({ 'x-correlation-id': 'a\nevent=falso' });
    expect(correlationIdDe(req as never)).toMatch(/^cid-/);
  });
});
