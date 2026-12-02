import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { costoBcrypt, EMISOR_POR_DEFECTO, leerConfigJwt, leerConfigUsuarios } from './auth.config';
import { AuthModule } from './auth.module';

const config = (valores: Record<string, string | undefined>) => ({ get: (clave: string) => valores[clave] });

describe('configuración de JWT y usuarios', () => {
  it('sin JWT_SECRET lanza un error (no hay valor por defecto)', () => {
    expect(() => leerConfigJwt(config({}) as never)).toThrow('Falta la variable de entorno JWT_SECRET');
  });

  it('un JWT_SECRET de menos de 32 caracteres se rechaza', () => {
    expect(() => leerConfigJwt(config({ JWT_SECRET: 'x'.repeat(31) }) as never)).toThrow('al menos 32');
  });

  it('con 32 o más caracteres devuelve el secreto y el emisor (por defecto o JWT_ISSUER)', () => {
    expect(leerConfigJwt(config({ JWT_SECRET: 'x'.repeat(32) }) as never)).toEqual({
      secreto: 'x'.repeat(32),
      emisor: EMISOR_POR_DEFECTO,
    });
    expect(leerConfigJwt(config({ JWT_SECRET: 'x'.repeat(40), JWT_ISSUER: 'otro' }) as never).emisor).toBe('otro');
  });

  it('faltan las contraseñas de los usuarios -> error con los nombres que faltan', () => {
    expect(() => leerConfigUsuarios(config({ ADMIN_PASSWORD: 'a' }) as never)).toThrow('VIEWER_PASSWORD');
    expect(() => leerConfigUsuarios(config({}) as never)).toThrow('ADMIN_PASSWORD, VIEWER_PASSWORD');
  });

  describe('AuthModule sin JWT_SECRET no arranca', () => {
    const guardado = process.env.JWT_SECRET;
    afterEach(() => {
      process.env.JWT_SECRET = guardado;
    });

    it('la compilación del módulo falla con el mensaje de la variable', async () => {
      delete process.env.JWT_SECRET;
      await expect(
        Test.createTestingModule({
          imports: [ConfigModule.forRoot({ ignoreEnvFile: true, isGlobal: true }), AuthModule],
        }).compile(),
      ).rejects.toThrow('Falta la variable de entorno JWT_SECRET');
    });
  });
});

describe('costoBcrypt', () => {
  it('fuera de NODE_ENV=test ignora BCRYPT_COST y usa 12', () => {
    expect(costoBcrypt({ NODE_ENV: 'production', BCRYPT_COST: '4' })).toBe(12);
    expect(costoBcrypt({ BCRYPT_COST: '4' })).toBe(12);
  });

  it('en pruebas acepta 4..12 y rechaza valores fuera de rango', () => {
    expect(costoBcrypt({ NODE_ENV: 'test', BCRYPT_COST: '4' })).toBe(4);
    expect(costoBcrypt({ NODE_ENV: 'test', BCRYPT_COST: '3' })).toBe(12);
    expect(costoBcrypt({ NODE_ENV: 'test' })).toBe(12);
  });
});
