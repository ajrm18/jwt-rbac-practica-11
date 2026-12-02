import { Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { auditar } from '../common/audit-logger';
import { costoBcrypt, leerConfigUsuarios } from './auth.config';
import { PayloadJwt, Rol } from './roles';

interface Usuario {
  id: number;
  email: string;
  rol: Rol;
  hash: string;
}

/** Mensaje único para los dos casos de fallo: no revela si el email existe. */
export const MENSAJE_CREDENCIALES_INVALIDAS = 'Credenciales inválidas';

export type MotivoFallo = 'usuario_inexistente' | 'password_incorrecta';

@Injectable()
export class AuthService implements OnModuleInit {
  private usuarios: Usuario[] = [];
  /** Hash de un valor aleatorio: se compara contra él cuando el email no existe (mismo tiempo). */
  private hashFicticio = '';

  constructor(
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
  ) {}

  /** Las contraseñas llegan por variables de entorno y se guardan solo como hash bcrypt. */
  async onModuleInit(): Promise<void> {
    const { passwordAdmin, passwordViewer } = leerConfigUsuarios(this.config);
    const costo = costoBcrypt();
    const [hashAdmin, hashViewer, hashFicticio] = await Promise.all([
      bcrypt.hash(passwordAdmin, costo),
      bcrypt.hash(passwordViewer, costo),
      bcrypt.hash(randomBytes(32).toString('hex'), costo),
    ]);
    this.usuarios = [
      { id: 1, email: 'admin@curso.edu', rol: 'admin', hash: hashAdmin },
      { id: 2, email: 'viewer@curso.edu', rol: 'viewer', hash: hashViewer },
    ];
    this.hashFicticio = hashFicticio;
  }

  /**
   * Devuelve el usuario si las credenciales son correctas. Siempre se ejecuta un bcrypt.compare,
   * también cuando el email no existe, para que el tiempo de respuesta no lo delate.
   */
  async validar(
    email: string,
    password: string,
  ): Promise<{ usuario: Usuario } | { motivo: MotivoFallo }> {
    const usuario = this.usuarios.find((u) => u.email === email.trim().toLowerCase());
    const coincide = await bcrypt.compare(password, usuario?.hash ?? this.hashFicticio);
    if (!usuario) return { motivo: 'usuario_inexistente' };
    if (!coincide) return { motivo: 'password_incorrecta' };
    return { usuario };
  }

  /** Paso 2: login. La respuesta es solo { access_token }. */
  async login(email: string, password: string, correlationId: string): Promise<{ access_token: string }> {
    const resultado = await this.validar(email, password);
    if ('motivo' in resultado) {
      auditar('auth.login.failed', {
        correlation_id: correlationId,
        status: 'failed',
        email,
        motivo: resultado.motivo,
      });
      throw new UnauthorizedException(MENSAJE_CREDENCIALES_INVALIDAS);
    }
    const { usuario } = resultado;
    const payload: PayloadJwt = { sub: usuario.id, rol: usuario.rol };
    const access_token = await this.jwt.signAsync(payload);
    auditar('auth.login.success', {
      correlation_id: correlationId,
      status: 'success',
      email: usuario.email,
      usuario_id: usuario.id,
      rol: usuario.rol,
    });
    return { access_token };
  }
}
