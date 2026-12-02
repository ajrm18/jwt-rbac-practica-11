import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configurarApp } from './../src/configurar-app';

const BASE = '/api/v1/productos';

describe('API de productos (e2e, PostgreSQL real)', () => {
  let app: INestApplication<App>;
  // Semana 11: las rutas de productos exigen JWT; estas pruebas de contrato usan el rol admin.
  let admin: ReturnType<typeof request.agent>;
  const creados: number[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configurarApp(app);
    await app.init();
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@curso.edu', password: process.env.ADMIN_PASSWORD })
      .expect(200);
    admin = request.agent(app.getHttpServer()).set('Authorization', `Bearer ${login.body.access_token as string}`);
  });

  afterAll(async () => {
    for (const id of creados) {
      await admin.delete(`${BASE}/${id}`);
    }
    await app.close();
  });

  it('GET /api/v1/health -> 200 con la base conectada y sin X-Powered-By', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', baseDatos: 'conectada' });
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  describe('POST /api/v1/productos (contrato JSON Schema v2)', () => {
    it('peticion formato v1 (sin categoria) -> 201 con Location', async () => {
      const res = await admin
        .post(BASE)
        .send({ nombre: 'E2E sin categoria', precio: 10 })
        .expect(201);
      creados.push(res.body.id);
      expect(res.headers.location).toBe(`${BASE}/${res.body.id}`);
      expect(res.body).toMatchObject({ nombre: 'E2E sin categoria', precio: 10, categoria: null });
    });

    it('con categoria "electronica" -> 201 y se persiste', async () => {
      const res = await admin
        .post(BASE)
        .send({ nombre: 'E2E laptop', precio: 899.99, categoria: 'electronica' })
        .expect(201);
      creados.push(res.body.id);
      const leido = await admin.get(`${BASE}/${res.body.id}`).expect(200);
      expect(leido.body.categoria).toBe('electronica');
      // P2-04: enlaces HATEOAS del GET por id.
      expect(leido.body._links).toEqual({
        self: { href: `${BASE}/${res.body.id}`, method: 'GET' },
        actualizar: { href: `${BASE}/${res.body.id}`, method: 'PUT' },
        actualizarPrecio: { href: `${BASE}/${res.body.id}`, method: 'PATCH' },
        eliminar: { href: `${BASE}/${res.body.id}`, method: 'DELETE' },
      });
    });

    it('precio con 3 decimales -> 201 y la respuesta coincide con lo guardado (P8-03)', async () => {
      const res = await admin
        .post(BASE)
        .send({ nombre: 'E2E tres decimales', precio: 10.555 })
        .expect(201);
      creados.push(res.body.id);
      const leido = await admin.get(`${BASE}/${res.body.id}`).expect(200);
      expect(res.body.precio).toBe(leido.body.precio);
      expect(leido.body.precio).toBe(10.56);
    });

    it.each([
      ['sin precio', { nombre: 'Auriculares' }, 'required'],
      ['campo stock', { nombre: 'Auriculares', precio: 10, stock: 5 }, 'additionalProperties'],
      ['precio negativo', { nombre: 'Auriculares', precio: -1 }, 'minimum'],
      ['precio gigante', { nombre: 'Auriculares', precio: 100000000 }, 'maximum'],
      ['categoria invalida', { nombre: 'Pelota', precio: 5, categoria: 'juguetes' }, 'enum'],
      ['nombre de solo espacios (P8-05)', { nombre: '   ', precio: 1 }, 'pattern'],
    ])('%s -> 400 del pipe ajv (%s)', async (_caso, body, keyword) => {
      const res = await admin.post(BASE).send(body).expect(400);
      expect(res.body.mensaje).toBe('El cuerpo de la peticion no cumple el contrato JSON Schema');
      expect(res.body.errores[0].keyword).toBe(keyword);
    });
  });

  describe('PUT y PATCH siguen con DTOs de class-validator', () => {
    it('PUT con campo extra -> 400 del ValidationPipe', async () => {
      const res = await admin
        .put(`${BASE}/1`)
        .send({ nombre: 'X', precio: 1, stock: 5 })
        .expect(400);
      expect(res.body.message).toContain('property stock should not exist');
    });

    it('precio 0 y categoria: POST y PUT aceptan lo mismo (P8-02)', async () => {
      const creado = await admin
        .post(BASE)
        .send({ nombre: 'E2E gratis', precio: 0 })
        .expect(201);
      creados.push(creado.body.id);
      await admin
        .put(`${BASE}/${creado.body.id}`)
        .send({ nombre: 'E2E gratis', precio: 0, categoria: 'hogar' })
        .expect(204);
      const leido = await admin.get(`${BASE}/${creado.body.id}`).expect(200);
      expect(leido.body).toMatchObject({ precio: 0, categoria: 'hogar' });
      await admin
        .put(`${BASE}/${creado.body.id}`)
        .send({ nombre: 'E2E gratis', precio: 0, categoria: 'juguetes' })
        .expect(400);
      await admin
        .patch(`${BASE}/${creado.body.id}`)
        .send({ precio: -1 })
        .expect(400);
    });

    it('PUT con nombre de solo espacios -> 400 (P8-05)', async () => {
      const res = await admin
        .put(`${BASE}/1`)
        .send({ nombre: '   ', precio: 1 })
        .expect(400);
      expect(res.body.message).toContain('nombre no puede ser solo espacios');
    });

    it('?nombre= busca % y _ de forma literal (P3-12)', async () => {
      const creado = await admin
        .post(BASE)
        .send({ nombre: 'E2E 100% algodon', precio: 3 })
        .expect(201);
      creados.push(creado.body.id);
      const conPorcentaje = await admin.get(BASE).query({ nombre: '100%' }).expect(200);
      expect(conPorcentaje.body.map((p: { id: number }) => p.id)).toContain(creado.body.id);
      const soloComodin = await admin.get(BASE).query({ nombre: '%' }).expect(200);
      expect(soloComodin.body.every((p: { nombre: string }) => p.nombre.includes('%'))).toBe(true);
      const guionBajo = await admin.get(BASE).query({ nombre: '_' }).expect(200);
      expect(guionBajo.body.every((p: { nombre: string }) => p.nombre.includes('_'))).toBe(true);
    });

    it('PATCH con precio gigante -> 400', async () => {
      await admin
        .patch(`${BASE}/1`)
        .send({ precio: 100000000 })
        .expect(400);
    });
  });

  describe('entradas fuera de rango no producen 500', () => {
    it.each(['1e3', '0', 'abc'])('GET con id %s -> 400 (P1-05)', async (id) => {
      const res = await admin.get(`${BASE}/${id}`).expect(400);
      expect(res.body.message).toBe('El id debe ser un entero entre 1 y 2147483647');
    });

    it.each(['get', 'delete'] as const)('%s con id 2147483648 -> 400', async (metodo) => {
      await admin[metodo](`${BASE}/2147483648`).expect(400);
    });

    it('id inexistente -> 404', async () => {
      await admin.get(`${BASE}/2147483647`).expect(404);
    });
  });
});
