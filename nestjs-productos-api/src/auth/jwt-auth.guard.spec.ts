import { motivoDe } from './jwt-auth.guard';
import { JwtStrategy } from './jwt.strategy';

describe('motivoDe (auditoría de 401)', () => {
  it.each([
    ['No auth token', 'sin_token'],
    ['jwt expired', 'token_expirado'],
    ['invalid signature', 'firma_invalida'],
    ['invalid algorithm', 'algoritmo_no_permitido'],
    ['jwt signature is required', 'sin_firma'],
    ['jwt issuer invalid. expected: x', 'emisor_invalido'],
    ['jwt malformed', 'token_malformado'],
    ['otra cosa', 'token_invalido'],
  ])('"%s" -> %s', (mensaje, motivo) => {
    expect(motivoDe(new Error(mensaje), undefined)).toBe(motivo);
  });
});

describe('JwtStrategy.validate', () => {
  const estrategia = new JwtStrategy({ get: (k: string) => (k === 'JWT_SECRET' ? 'q'.repeat(40) : undefined) } as never);

  it('devuelve { id, rol } a partir de { sub, rol }', () => {
    expect(estrategia.validate({ sub: 1, rol: 'admin' })).toEqual({ id: 1, rol: 'admin' });
  });

  it.each([{ sub: '1', rol: 'admin' }, { sub: 1, rol: 'root' }, {}])('payload inesperado %p -> error', (payload) => {
    expect(() => estrategia.validate(payload)).toThrow('Token inválido');
  });
});
