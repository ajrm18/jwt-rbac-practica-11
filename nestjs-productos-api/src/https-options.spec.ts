import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { opcionesHttps } from './https-options';

describe('opcionesHttps (Paso 8)', () => {
  let carpeta: string;
  beforeAll(() => {
    carpeta = mkdtempSync(join(tmpdir(), 'p11-tls-'));
    writeFileSync(join(carpeta, 'key.pem'), 'clave de prueba');
    writeFileSync(join(carpeta, 'cert.pem'), 'certificado de prueba');
  });
  afterAll(() => rmSync(carpeta, { recursive: true, force: true }));

  it('sin HTTPS_ENABLED=true no activa TLS', () => {
    expect(opcionesHttps({})).toEqual({});
    expect(opcionesHttps({ HTTPS_ENABLED: 'false' })).toEqual({});
  });

  it('con HTTPS_ENABLED=true y los dos archivos devuelve key y cert', () => {
    const r = opcionesHttps({
      HTTPS_ENABLED: 'true',
      TLS_KEY_PATH: join(carpeta, 'key.pem'),
      TLS_CERT_PATH: join(carpeta, 'cert.pem'),
    });
    expect(r.opciones?.key.toString()).toBe('clave de prueba');
    expect(r.opciones?.cert.toString()).toBe('certificado de prueba');
  });

  it('con HTTPS_ENABLED=true pero sin certificado sigue en HTTP y avisa', () => {
    const r = opcionesHttps({ HTTPS_ENABLED: 'true', TLS_KEY_PATH: join(carpeta, 'key.pem'), TLS_CERT_PATH: join(carpeta, 'no-existe.pem') });
    expect(r.opciones).toBeUndefined();
    expect(r.aviso).toContain('no-existe.pem');
  });
});
