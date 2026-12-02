#!/usr/bin/env node
// Paso 4: a partir de un token real (de viewer) genera las variantes manipuladas que la API y Kong
// deben rechazar. No necesita el secreto. Imprime JSON: { nombre: token }.
//
// Uso: node scripts/tokens-manipulados.mjs <token>
//
// Ojo con el "último carácter": una firma HS256 son 32 bytes = 43 caracteres base64url; el último
// solo aporta 4 bits útiles y 2 de relleno. Si se cambia por otro que difiere solo en esos 2 bits,
// la firma decodificada es la MISMA: un verificador que compare bytes aceptaría el token "alterado"
// (falso "la API acepta tokens alterados"). Por eso la prueba principal cambia un carácter del MEDIO.
// Medido en esta práctica: jsonwebtoken (la API) compara la firma como texto base64url y rechaza
// también la variante de solo relleno (ver docs/evidencia-tokens.txt); Kong se mide en el Paso 7.
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const token = process.argv[2];
if (!token || token.split('.').length !== 3) {
  console.error('Uso: node scripts/tokens-manipulados.mjs <token JWT>');
  process.exit(1);
}
const [cabecera, payload, firma] = token.split('.');

/** Cambia el carácter en la posición i por otro que altera bits útiles (xor 32: otro sextete). */
function cambiar(texto, i, xor) {
  const actual = ALFABETO.indexOf(texto[i]);
  return texto.slice(0, i) + ALFABETO[actual ^ xor] + texto.slice(i + 1);
}

const medio = Math.floor(firma.length / 2);
const ultimo = firma.length - 1;
const json = (parte) => JSON.parse(Buffer.from(parte, 'base64url').toString());
const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');

const salida = {
  // 1) Un carácter del medio de la firma cambiado: firma inválida -> 401.
  firma_caracter_medio: `${cabecera}.${payload}.${cambiar(firma, medio, 32)}`,
  // 2a) Último carácter cambiado SOLO en los 2 bits de relleno (xor 1): misma firma -> sigue siendo válido.
  firma_ultimo_solo_relleno: `${cabecera}.${payload}.${cambiar(firma, ultimo, 1)}`,
  // 2b) Último carácter cambiado en un bit útil (xor 4): firma inválida -> 401.
  firma_ultimo_bit_util: `${cabecera}.${payload}.${cambiar(firma, ultimo, 4)}`,
  // 3) Payload editado a rol admin conservando la firma original -> 401.
  payload_rol_admin: `${cabecera}.${b64url({ ...json(payload), rol: 'admin' })}.${firma}`,
  // 4) alg: none sin firma -> 401.
  alg_none: `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ ...json(payload), rol: 'admin' })}.`,
};

process.stdout.write(`${JSON.stringify(salida, null, 2)}\n`);
