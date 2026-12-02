import { BadRequestException } from '@nestjs/common';
import { ParseIdPipe } from './parse-id.pipe';

describe('ParseIdPipe (P1-05)', () => {
  const pipe = new ParseIdPipe();

  it.each([
    ['1', 1],
    ['42', 42],
    ['2147483647', 2147483647],
  ])('acepta %s', (valor, esperado) => {
    expect(pipe.transform(valor)).toBe(esperado);
  });

  it.each(['1e3', 'abc', '0', '-1', '2147483648', '99999999999999999999', '1.5', ' 1', ''])(
    'rechaza "%s" con 400',
    (valor) => {
      expect(() => pipe.transform(valor)).toThrow(BadRequestException);
    },
  );
});
