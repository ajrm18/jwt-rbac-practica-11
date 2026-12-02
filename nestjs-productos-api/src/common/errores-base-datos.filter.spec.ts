import { ArgumentsHost, NotFoundException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { ErroresBaseDatosFilter, esErrorDeConexion } from './errores-base-datos.filter';

function hostFalso() {
  const res = {
    statusCode: 0,
    cuerpo: undefined as unknown,
    status(codigo: number) {
      this.statusCode = codigo;
      return this;
    },
    json(cuerpo: unknown) {
      this.cuerpo = cuerpo;
      return this;
    },
  };
  const host = {
    switchToHttp: () => ({ getResponse: () => res, getRequest: () => ({}) }),
    getArgByIndex: () => res,
    getArgs: () => [{}, res],
    getType: () => 'http',
  } as unknown as ArgumentsHost;
  return { host, res };
}

function errorConCodigo(codigo: string): Error {
  return Object.assign(new Error(`connect ${codigo} 127.0.0.1:5432`), { code: codigo });
}

describe('ErroresBaseDatosFilter', () => {
  const filtro = new ErroresBaseDatosFilter();

  it.each(['ECONNREFUSED', 'ETIMEDOUT', '57P01'])('error de conexion %s -> 503 (P8-08)', (codigo) => {
    const { host, res } = hostFalso();
    filtro.catch(errorConCodigo(codigo), host);
    expect(res.statusCode).toBe(503);
    expect(JSON.stringify(res.cuerpo)).not.toContain('127.0.0.1');
  });

  it('QueryFailedError 22003 -> 400', () => {
    const { host, res } = hostFalso();
    filtro.catch(new QueryFailedError('SELECT', [], errorConCodigo('22003')), host);
    expect(res.statusCode).toBe(400);
  });

  it('otro QueryFailedError -> 500 sin SQL en la respuesta', () => {
    const { host, res } = hostFalso();
    filtro.catch(new QueryFailedError('SELECT secreto', ['x'], errorConCodigo('42P01')), host);
    expect(res.statusCode).toBe(500);
    expect(JSON.stringify(res.cuerpo)).not.toContain('secreto');
  });

  it('reconoce "Connection terminated" sin codigo', () => {
    expect(esErrorDeConexion(new Error('Connection terminated unexpectedly'))).toBe(true);
    expect(esErrorDeConexion(new NotFoundException())).toBe(false);
  });
});
