import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';

const SECRETO = 's'.repeat(40);

// Se envuelve bcrypt.compare para comprobar que también se ejecuta cuando el email no existe.
jest.mock('bcrypt', () => {
  const real = jest.requireActual<typeof import('bcrypt')>('bcrypt');
  return { ...real, compare: jest.fn(real.compare) };
});

process.env.BCRYPT_COST = '4'; // solo en pruebas (NODE_ENV=test)

describe('AuthService', () => {
  let servicio: AuthService;
  let jwt: JwtService;
  let lineas: string[];

  beforeAll(async () => {
    const valores: Record<string, string> = { ADMIN_PASSWORD: 'clave-admin-prueba', VIEWER_PASSWORD: 'clave-viewer-prueba' };
    jwt = new JwtService({ secret: SECRETO, signOptions: { algorithm: 'HS256', expiresIn: '15m', issuer: 'emisor-prueba' } });
    servicio = new AuthService({ get: (k: string) => valores[k] } as unknown as ConfigService, jwt);
    await servicio.onModuleInit();
  });

  beforeEach(() => {
    lineas = [];
    jest.spyOn(console, 'log').mockImplementation((l: string) => {
      lineas.push(l);
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('login correcto devuelve solo access_token con { sub, rol, iss } y caducidad de 15 min', async () => {
    const res = await servicio.login('viewer@curso.edu', 'clave-viewer-prueba', 'cid-1');
    expect(Object.keys(res)).toEqual(['access_token']);
    const datos = await jwt.verifyAsync<{ sub: number; rol: string; iss: string; iat: number; exp: number }>(
      res.access_token,
      { secret: SECRETO },
    );
    expect(datos).toMatchObject({ sub: 2, rol: 'viewer', iss: 'emisor-prueba' });
    expect(datos.exp - datos.iat).toBe(900);
    expect(JSON.parse(lineas[0])).toMatchObject({ event: 'auth.login.success', rol: 'viewer', correlation_id: 'cid-1' });
  });

  it('el email no distingue mayúsculas ni espacios', async () => {
    await expect(servicio.login(' Admin@Curso.edu ', 'clave-admin-prueba', 'cid-2')).resolves.toHaveProperty(
      'access_token',
    );
  });

  it.each([
    ['admin@curso.edu', 'mala', 'password_incorrecta'],
    ['nadie@curso.edu', 'mala', 'usuario_inexistente'],
  ])('%s con clave incorrecta -> 401 "Credenciales inválidas" (motivo %s solo en el log)', async (email, clave, motivo) => {
    const promesa = servicio.login(email, clave, 'cid-3');
    await expect(promesa).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(promesa).rejects.toThrow('Credenciales inválidas');
    expect(JSON.parse(lineas[0])).toMatchObject({ event: 'auth.login.failed', motivo });
    expect(lineas.join()).not.toContain('mala');
  });

  it('con un email inexistente también ejecuta bcrypt.compare contra un hash ficticio (mismo costo, no delata el email)', async () => {
    const compare = bcrypt.compare as unknown as jest.Mock;
    compare.mockClear();
    await servicio.validar('nadie@curso.edu', 'x');
    expect(compare).toHaveBeenCalledTimes(1);
    expect(compare.mock.calls[0][1]).toMatch(/^\$2b\$04\$/);
  });

  it('sin ADMIN_PASSWORD o VIEWER_PASSWORD la inicialización falla', async () => {
    const sinClaves = new AuthService({ get: () => undefined } as unknown as ConfigService, jwt);
    await expect(sinClaves.onModuleInit()).rejects.toThrow('ADMIN_PASSWORD, VIEWER_PASSWORD');
  });
});
