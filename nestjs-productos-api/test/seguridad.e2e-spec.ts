import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';
import { reiniciarLimiteLogin } from './../src/auth/limite-login.guard';

const BASE = '/api/v1/productos';
const LOGIN = '/api/v1/auth/login';
const b64url = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');

/** Firma un token con el secreto de las pruebas (para simular uno caducado o con otro emisor). */
function firmar(payload: object): string {
  const cabecera = b64url({ alg: 'HS256', typ: 'JWT' });
  const cuerpo = b64url(payload);
  const firma = createHmac('sha256', process.env.JWT_SECRET as string)
    .update(`${cabecera}.${cuerpo}`)
    .digest('base64url');
  return `${cabecera}.${cuerpo}.${firma}`;
}

describe('Seguridad: JWT + RBAC + auditoría (e2e, Semana 11)', () => {
  let app: INestApplication<App>;
  let tokenAdmin: string;
  let tokenViewer: string;
  let lineas: string[];
  const creados: number[] = [];

  const http = () => request(app.getHttpServer());
  const login = (email: string, password: string | undefined) => http().post(LOGIN).send({ email, password });
  const conToken = (token: string) => ({ Authorization: `Bearer ${token}` });
  const auditoria = () =>
    lineas
      .filter((l) => l.startsWith('{'))
      .map((l) => JSON.parse(l) as Record<string, unknown>)
      .filter((e) => typeof e.event === 'string' && e.event.startsWith('auth.'));

  beforeAll(async () => {
    const modulo: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication();
    configurarApp(app);
    await app.init();
    tokenAdmin = (await login('admin@curso.edu', process.env.ADMIN_PASSWORD).expect(200)).body.access_token;
    tokenViewer = (await login('viewer@curso.edu', process.env.VIEWER_PASSWORD).expect(200)).body.access_token;
  });

  beforeEach(() => {
    lineas = [];
    jest.spyOn(console, 'log').mockImplementation((l: string) => {
      lineas.push(String(l));
    });
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    for (const id of creados) await http().delete(`${BASE}/${id}`).set(conToken(tokenAdmin));
    await app.close();
  });

  describe('Paso 2: login', () => {
    it('credenciales correctas -> 200 y SOLO { access_token } (HS256, 15 min, iss)', async () => {
      const res = await login('admin@curso.edu', process.env.ADMIN_PASSWORD).expect(200);
      expect(Object.keys(res.body)).toEqual(['access_token']);
      const [cabecera, payload] = (res.body.access_token as string).split('.');
      expect(JSON.parse(Buffer.from(cabecera, 'base64url').toString())).toMatchObject({ alg: 'HS256' });
      const datos = JSON.parse(Buffer.from(payload, 'base64url').toString());
      expect(datos).toMatchObject({ sub: 1, rol: 'admin', iss: process.env.JWT_ISSUER });
      expect(datos.exp - datos.iat).toBe(15 * 60);
    });

    it('password incorrecta y email inexistente -> el mismo 401 "Credenciales inválidas"', async () => {
      const a = await login('admin@curso.edu', 'incorrecta').expect(401);
      const b = await login('nadie@curso.edu', 'incorrecta').expect(401);
      expect(a.body).toEqual(b.body);
      expect(a.body.message).toBe('Credenciales inválidas');
      const motivos = auditoria().map((e) => e.motivo);
      expect(motivos).toEqual(['password_incorrecta', 'usuario_inexistente']);
    });

    it('cuerpo inválido -> 400', async () => {
      await http().post(LOGIN).send({ email: 'no-es-correo', password: '' }).expect(400);
    });
  });

  describe('Paso 3: lecturas protegidas, health público', () => {
    it('GET /api/v1/health sin token -> 200', async () => {
      await http().get('/api/v1/health').expect(200);
    });

    it.each([BASE, `${BASE}/1`])('GET %s sin token -> 401 y auth.unauthorized', async (ruta) => {
      await http().get(ruta).expect(401);
      expect(auditoria()).toEqual([expect.objectContaining({ event: 'auth.unauthorized', motivo: 'sin_token' })]);
    });

    it('GET con token de viewer -> 200', async () => {
      await http().get(BASE).set(conToken(tokenViewer)).expect(200);
    });
  });

  describe('Paso 4: tokens manipulados', () => {
    const firmaMedio = (t: string) => {
      const [c, p, f] = t.split('.');
      const i = Math.floor(f.length / 2);
      return `${c}.${p}.${f.slice(0, i)}${f[i] === 'A' ? 'B' : 'A'}${f.slice(i + 1)}`;
    };

    it('firma alterada en el medio -> 401', async () => {
      await http().get(BASE).set(conToken(firmaMedio(tokenViewer))).expect(401);
    });

    it('payload cambiado a rol admin con la firma original -> 401', async () => {
      const [c, p, f] = tokenViewer.split('.');
      const datos = JSON.parse(Buffer.from(p, 'base64url').toString());
      await http()
        .post(BASE)
        .set(conToken(`${c}.${b64url({ ...datos, rol: 'admin' })}.${f}`))
        .send({ nombre: 'no debe crearse', precio: 1 })
        .expect(401);
    });

    it('alg: none -> 401', async () => {
      const p = tokenViewer.split('.')[1];
      await http().get(BASE).set(conToken(`${b64url({ alg: 'none', typ: 'JWT' })}.${p}.`)).expect(401);
    });

    it('token caducado (firma válida) -> 401 con motivo token_expirado', async () => {
      const ahora = Math.floor(Date.now() / 1000);
      const caducado = firmar({ sub: 1, rol: 'admin', iss: process.env.JWT_ISSUER, iat: ahora - 960, exp: ahora - 60 });
      await http().get(BASE).set(conToken(caducado)).expect(401);
      expect(auditoria()[0]).toMatchObject({ motivo: 'token_expirado' });
    });

    it('token con otro emisor (firma válida) -> 401', async () => {
      const ahora = Math.floor(Date.now() / 1000);
      await http()
        .get(BASE)
        .set(conToken(firmar({ sub: 1, rol: 'admin', iss: 'otro-emisor', iat: ahora, exp: ahora + 60 })))
        .expect(401);
    });

    it('token bien firmado con un rol desconocido -> 401', async () => {
      const ahora = Math.floor(Date.now() / 1000);
      await http()
        .get(BASE)
        .set(conToken(firmar({ sub: 1, rol: 'root', iss: process.env.JWT_ISSUER, iat: ahora, exp: ahora + 60 })))
        .expect(401);
    });
  });

  describe('Paso 5: roles', () => {
    it('viewer: POST, PUT, PATCH y DELETE -> 403 y auth.forbidden', async () => {
      const t = conToken(tokenViewer);
      await http().post(BASE).set(t).send({ nombre: 'X', precio: 1 }).expect(403);
      await http().put(`${BASE}/1`).set(t).send({ nombre: 'X', precio: 1 }).expect(403);
      await http().patch(`${BASE}/1`).set(t).send({ precio: 1 }).expect(403);
      await http().delete(`${BASE}/1`).set(t).expect(403);
      const eventos = auditoria();
      expect(eventos).toHaveLength(4);
      expect(eventos.every((e) => e.event === 'auth.forbidden' && e.rol === 'viewer')).toBe(true);
    });

    it('viewer con un cuerpo inválido -> 403 (el guard actúa antes que el pipe)', async () => {
      await http().post(BASE).set(conToken(tokenViewer)).send({ precio: -1 }).expect(403);
    });

    it('admin con un cuerpo inválido -> 400 del pipe JSON Schema (la validación sigue activa)', async () => {
      await http().post(BASE).set(conToken(tokenAdmin)).send({ precio: -1 }).expect(400);
    });

    it('admin: POST válido -> 201', async () => {
      const res = await http()
        .post(BASE)
        .set(conToken(tokenAdmin))
        .send({ nombre: 'E2E seguridad', precio: 5 })
        .expect(201);
      creados.push(res.body.id);
    });
  });

  describe('Paso 6: correlation id y auditoría', () => {
    it('sin X-Correlation-Id se genera cid-<uuid> y se devuelve', async () => {
      const res = await http().get('/api/v1/health').expect(200);
      expect(res.headers['x-correlation-id']).toMatch(/^cid-[0-9a-f-]{36}$/);
    });

    it('el X-Correlation-Id entrante se respeta y llega a la auditoría', async () => {
      const res = await http().get(BASE).set('X-Correlation-Id', 'cid-e2e-123').expect(401);
      expect(res.headers['x-correlation-id']).toBe('cid-e2e-123');
      expect(auditoria()[0]).toMatchObject({ correlation_id: 'cid-e2e-123' });
    });

    it('ningún log contiene la contraseña, el hash ni el token', async () => {
      await login('admin@curso.edu', process.env.ADMIN_PASSWORD).expect(200);
      await login('admin@curso.edu', 'otra-clave-incorrecta').expect(401);
      await http().get(BASE).set(conToken(tokenViewer)).expect(200);
      await http().delete(`${BASE}/1`).set(conToken(tokenViewer)).expect(403);
      const todo = lineas.join('\n');
      for (const prohibido of [
        process.env.ADMIN_PASSWORD as string,
        'otra-clave-incorrecta',
        tokenViewer,
        tokenViewer.split('.')[2],
        '$2b$',
        'Bearer',
      ]) {
        expect(todo).not.toContain(prohibido);
      }
      expect(auditoria().map((e) => e.event)).toEqual(['auth.login.success', 'auth.login.failed', 'auth.forbidden']);
    });
  });

  describe('P11-03: límite de intentos de login en la propia API', () => {
    const guardado = process.env.LOGIN_LIMITE_POR_MINUTO;
    beforeEach(() => {
      reiniciarLimiteLogin();
      process.env.LOGIN_LIMITE_POR_MINUTO = '3';
    });
    afterEach(() => {
      process.env.LOGIN_LIMITE_POR_MINUTO = guardado;
      reiniciarLimiteLogin();
    });

    it('al pasar el límite responde 429 con Retry-After, aunque la clave sea correcta, y lo registra', async () => {
      for (let i = 0; i < 3; i++) await login('admin@curso.edu', 'clave-incorrecta').expect(401);
      const res = await login('admin@curso.edu', process.env.ADMIN_PASSWORD).set('X-Correlation-Id', 'cid-e2e-limite').expect(429);
      expect(res.body.message).toContain('Demasiados intentos');
      expect(Number(res.headers['retry-after'])).toBeGreaterThanOrEqual(1);
      expect(res.body).not.toHaveProperty('access_token');
      expect(auditoria().at(-1)).toMatchObject({ event: 'auth.login.failed', motivo: 'limite_intentos', correlation_id: 'cid-e2e-limite' });
    });

    it('las rutas de productos no se ven afectadas por el límite del login', async () => {
      for (let i = 0; i < 4; i++) await login('nadie@curso.edu', 'x').expect(i < 3 ? 401 : 429);
      await http().get(BASE).set(conToken(tokenViewer)).expect(200);
    });
  });
});
