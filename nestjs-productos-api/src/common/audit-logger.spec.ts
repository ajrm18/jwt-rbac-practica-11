import { auditar, limpiarCampos } from './audit-logger';

describe('audit-logger (Paso 6)', () => {
  let lineas: string[];

  beforeEach(() => {
    lineas = [];
    jest.spyOn(console, 'log').mockImplementation((l: string) => {
      lineas.push(l);
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('escribe una sola línea JSON con el formato de la P7/P10', () => {
    auditar('auth.login.success', { correlation_id: 'cid-1', status: 'success', email: 'admin@curso.edu', rol: 'admin' });
    expect(lineas).toHaveLength(1);
    expect(lineas[0]).not.toContain('\n');
    expect(JSON.parse(lineas[0])).toMatchObject({
      service: 'productos-api-p11',
      event: 'auth.login.success',
      correlation_id: 'cid-1',
      status: 'success',
      email: 'admin@curso.edu',
      rol: 'admin',
    });
  });

  it('nunca registra contraseñas, hashes, tokens ni Authorization', () => {
    const token = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.firma';
    auditar('auth.login.failed', {
      correlation_id: 'cid-2',
      status: 'failed',
      motivo: 'password_incorrecta',
      password: 'Secreta123!',
      passwordHash: '$2b$12$abcdefghijklmnopqrstuv',
      access_token: token,
      authorization: `Bearer ${token}`,
      Authorization: `Bearer ${token}`,
      jwtSecret: 'x'.repeat(40),
      detalle: token,
      otro: '$2b$12$abcdefghijklmnopqrstuv',
    });
    const linea = lineas[0];
    for (const prohibido of ['Secreta123!', '$2b$12$', token, 'Bearer', 'x'.repeat(40)]) {
      expect(linea).not.toContain(prohibido);
    }
    expect(JSON.parse(linea)).toMatchObject({ motivo: 'password_incorrecta' });
  });

  it('limpiarCampos conserva los campos normales', () => {
    expect(limpiarCampos({ metodo: 'POST', ruta: '/api/v1/productos', rol: 'viewer' })).toEqual({
      metodo: 'POST',
      ruta: '/api/v1/productos',
      rol: 'viewer',
    });
  });
});
