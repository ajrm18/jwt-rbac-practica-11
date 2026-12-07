import { randomBytes } from 'node:crypto';

/**
 * Valores solo para las pruebas: se generan al azar en cada ejecución si no vienen del entorno,
 * así no queda ningún secreto fijo en el repositorio.
 */
const aleatorio = (bytes: number) => randomBytes(bytes).toString('base64url');

// bcrypt barato solo en pruebas (costoBcrypt lo ignora fuera de NODE_ENV=test).
process.env.BCRYPT_COST ??= '4';
// Límite de login alto en las e2e (hacen muchos logins seguidos); la prueba del 429 lo baja.
process.env.LOGIN_LIMITE_POR_MINUTO ??= '1000';
process.env.JWT_SECRET ??= aleatorio(48);
process.env.JWT_ISSUER ??= 'productos-api-p11';
process.env.ADMIN_PASSWORD ??= `prueba-admin-${aleatorio(9)}`;
process.env.VIEWER_PASSWORD ??= `prueba-viewer-${aleatorio(9)}`;
