import { Controller, ForbiddenException, Get, INestApplication, UseGuards } from '@nestjs/common';
import { ExecutionContext } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from './jwt-auth.guard';
import { JwtStrategy } from './jwt.strategy';
import { Roles, UsuarioAutenticado } from './roles';
import { RolesGuard } from './roles.guard';

function contexto(usuario: UsuarioAutenticado | undefined, rolesMetodo?: string[], rolesClase?: string[]) {
  const handler = () => undefined;
  class Clase {}
  if (rolesMetodo) Reflect.defineMetadata('roles', rolesMetodo, handler);
  if (rolesClase) Reflect.defineMetadata('roles', rolesClase, Clase);
  return {
    getHandler: () => handler,
    getClass: () => Clase,
    switchToHttp: () => ({
      getRequest: () => ({ user: usuario, method: 'POST', originalUrl: '/api/v1/productos', headers: {} }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard (Paso 5)', () => {
  const guard = new RolesGuard(new Reflector());
  beforeEach(() => jest.spyOn(console, 'log').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('sin @Roles deja pasar', () => {
    expect(guard.canActivate(contexto({ id: 2, rol: 'viewer' }))).toBe(true);
  });

  it('admin en una ruta @Roles("admin") pasa', () => {
    expect(guard.canActivate(contexto({ id: 1, rol: 'admin' }, ['admin']))).toBe(true);
  });

  it('viewer en una ruta @Roles("admin") -> 403 y auth.forbidden con motivo rol_insuficiente', () => {
    expect(() => guard.canActivate(contexto({ id: 2, rol: 'viewer' }, ['admin']))).toThrow(ForbiddenException);
    expect(JSON.parse((console.log as jest.Mock).mock.calls[0][0] as string)).toMatchObject({
      event: 'auth.forbidden',
      rol: 'viewer',
      motivo: 'rol_insuficiente',
    });
  });

  it('getAllAndOverride: el @Roles del método tiene prioridad sobre el de la clase', () => {
    expect(guard.canActivate(contexto({ id: 2, rol: 'viewer' }, ['viewer'], ['admin']))).toBe(true);
    expect(() => guard.canActivate(contexto({ id: 2, rol: 'viewer' }, undefined, ['admin']))).toThrow(
      ForbiddenException,
    );
  });
});

/**
 * Paso 5: ¿qué pasa si los guards se declaran al revés? RolesGuard corre primero, request.user
 * todavía no existe y responde 403 incluso a un admin con token válido (y 403 en vez de 401 sin
 * token). Por eso el orden correcto es @UseGuards(JwtAuthGuard, RolesGuard).
 */
describe('orden de los guards', () => {
  @Controller()
  class PruebaController {
    @Get('correcto')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    correcto() {
      return { ok: true };
    }

    @Get('invertido')
    @UseGuards(RolesGuard, JwtAuthGuard)
    @Roles('admin')
    invertido() {
      return { ok: true };
    }
  }

  let app: INestApplication;
  let tokenAdmin: string;
  const secreto = 'z'.repeat(40);

  beforeAll(async () => {
    process.env.JWT_SECRET = secreto;
    const modulo = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ ignoreEnvFile: true }),
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({ secret: secreto, signOptions: { algorithm: 'HS256', expiresIn: '15m', issuer: 'productos-api-p11' } }),
      ],
      controllers: [PruebaController],
      providers: [JwtStrategy],
    }).compile();
    app = modulo.createNestApplication();
    await app.init();
    tokenAdmin = modulo.get(JwtService).sign({ sub: 1, rol: 'admin' });
  });

  beforeEach(() => jest.spyOn(console, 'log').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => app.close());

  it('orden correcto: admin -> 200; sin token -> 401', async () => {
    await request(app.getHttpServer()).get('/correcto').set('Authorization', `Bearer ${tokenAdmin}`).expect(200);
    await request(app.getHttpServer()).get('/correcto').expect(401);
  });

  it('orden invertido: admin con token válido -> 403 (sin_usuario_autenticado); sin token -> 403, no 401', async () => {
    await request(app.getHttpServer()).get('/invertido').set('Authorization', `Bearer ${tokenAdmin}`).expect(403);
    await request(app.getHttpServer()).get('/invertido').expect(403);
    const eventos = (console.log as jest.Mock).mock.calls.map((c) => JSON.parse(c[0] as string) as { motivo: string });
    expect(eventos.every((e) => e.motivo === 'sin_usuario_autenticado')).toBe(true);
  });
});
