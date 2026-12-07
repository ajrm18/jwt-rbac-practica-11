import { ExecutionContext, HttpException } from '@nestjs/common';
import {
  ipDelCliente,
  LIMITE_LOGIN_POR_DEFECTO,
  LimiteLoginGuard,
  limiteLogin,
  MENSAJE_DEMASIADOS_INTENTOS,
  reiniciarLimiteLogin,
} from './limite-login.guard';

function contexto(headers: Record<string, string>, ip = '10.0.0.1') {
  const cabecerasRespuesta: Record<string, string> = {};
  const req = { headers, ip, socket: {} };
  const res = { setHeader: (k: string, v: string) => (cabecerasRespuesta[k] = v) };
  const ctx = {
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  } as unknown as ExecutionContext;
  return { ctx, cabecerasRespuesta };
}

describe('LimiteLoginGuard (P11-03)', () => {
  const guardado = process.env.LOGIN_LIMITE_POR_MINUTO;
  let lineas: string[];

  beforeEach(() => {
    reiniciarLimiteLogin();
    process.env.LOGIN_LIMITE_POR_MINUTO = '3';
    lineas = [];
    jest.spyOn(console, 'log').mockImplementation((l: string) => {
      lineas.push(l);
    });
  });
  afterEach(() => {
    process.env.LOGIN_LIMITE_POR_MINUTO = guardado;
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('deja pasar hasta el límite y luego responde 429 con Retry-After y un evento de auditoría', () => {
    const guard = new LimiteLoginGuard();
    const { ctx, cabecerasRespuesta } = contexto({ 'x-correlation-id': 'cid-limite' });
    for (let i = 0; i < 3; i++) expect(guard.canActivate(ctx)).toBe(true);
    let error: unknown;
    try {
      guard.canActivate(ctx);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(429);
    expect((error as HttpException).message).toBe(MENSAJE_DEMASIADOS_INTENTOS);
    expect(Number(cabecerasRespuesta['Retry-After'])).toBeGreaterThanOrEqual(1);
    expect(JSON.parse(lineas[0])).toMatchObject({
      event: 'auth.login.failed',
      status: 'denied',
      motivo: 'limite_intentos',
      correlation_id: 'cid-limite',
    });
  });

  it('cuenta por IP: otra IP tiene su propio cupo', () => {
    const guard = new LimiteLoginGuard();
    const a = contexto({}, '10.0.0.1').ctx;
    for (let i = 0; i < 3; i++) guard.canActivate(a);
    expect(() => guard.canActivate(a)).toThrow(HttpException);
    expect(guard.canActivate(contexto({}, '10.0.0.2').ctx)).toBe(true);
  });

  it('pasado un minuto la ventana se reinicia', () => {
    jest.useFakeTimers();
    const guard = new LimiteLoginGuard();
    const { ctx } = contexto({});
    for (let i = 0; i < 3; i++) guard.canActivate(ctx);
    expect(() => guard.canActivate(ctx)).toThrow(HttpException);
    jest.advanceTimersByTime(60_000);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('usa CF-Connecting-IP (Render/Cloudflare) antes que la IP de la conexión', () => {
    const req = { headers: { 'cf-connecting-ip': ' 203.0.113.7 ' }, ip: '10.1.1.1', socket: {} };
    expect(ipDelCliente(req as never)).toBe('203.0.113.7');
    expect(ipDelCliente({ headers: {}, ip: '10.1.1.1', socket: {} } as never)).toBe('10.1.1.1');
  });

  it('LOGIN_LIMITE_POR_MINUTO inválido usa el valor por defecto', () => {
    expect(limiteLogin({ LOGIN_LIMITE_POR_MINUTO: 'x' })).toBe(LIMITE_LOGIN_POR_DEFECTO);
    expect(limiteLogin({ LOGIN_LIMITE_POR_MINUTO: '0' })).toBe(LIMITE_LOGIN_POR_DEFECTO);
    expect(limiteLogin({})).toBe(10);
    expect(limiteLogin({ LOGIN_LIMITE_POR_MINUTO: '25' })).toBe(25);
  });
});
