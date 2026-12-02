#!/usr/bin/env node
// Paso 4: firma un JWT HS256 válido pero YA CADUCADO (exp hace 1 minuto) con el JWT_SECRET real.
// Sirve para comprobar que la API (ignoreExpiration: false) y Kong (claims_to_verify: exp) lo rechazan.
//
// Uso (el secreto se lee de la variable de entorno; nunca se pasa como argumento ni se imprime):
//   PowerShell: $env:JWT_SECRET = "..."; node scripts/generar-token-expirado.mjs [rol] [iss]
//   bash:       JWT_SECRET=... node scripts/generar-token-expirado.mjs [rol] [iss]
import { createHmac } from 'node:crypto';

const secreto = process.env.JWT_SECRET;
if (!secreto) {
  console.error('Falta la variable de entorno JWT_SECRET');
  process.exit(1);
}
const rol = process.argv[2] ?? 'admin';
const iss = process.argv[3] ?? process.env.JWT_ISSUER ?? 'productos-api-p11';
const ahora = Math.floor(Date.now() / 1000);

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const cabecera = b64url({ alg: 'HS256', typ: 'JWT' });
const payload = b64url({ sub: 1, rol, iss, iat: ahora - 16 * 60, exp: ahora - 60 });
const firma = createHmac('sha256', secreto).update(`${cabecera}.${payload}`).digest('base64url');

process.stdout.write(`${cabecera}.${payload}.${firma}\n`);
