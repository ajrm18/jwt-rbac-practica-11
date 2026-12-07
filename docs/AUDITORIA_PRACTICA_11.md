# Auditoría · Práctica 11 · Seguridad: JWT + RBAC sobre nestjs-productos-api

## 1. Datos del proyecto

| Campo | Valor |
|---|---|
| Asignatura | Integración de Sistemas · PUCE · Semana 11 |
| Autor | Anthony Rosero (`ajrm18`) · trabajo individual |
| Repositorio | https://github.com/ajrm18/jwt-rbac-practica-11 (público, rama `main`) |
| Commit auditado | `035234c` (docs: verificación en la nube (11/11) y comprobación 11 compatible con Cloudflare) |
| Proyectos | `nestjs-productos-api` (copia de la API de la Semana 7, NestJS 12, CommonJS) y `kong-gateway/` (Kong 3.6 DB-less, plantilla + `entrypoint.sh`) |
| Nube | Render free (Oregon): `ajrm18-p11-productos-api` (Node 24) y `ajrm18-p11-kong` (Docker); Neon `practica-11` |
| Fecha | 2026-12-02 (pruebas dinámicas) · 2026-12-07 (comprobación de que la nube sigue respondiendo y redacción) |
| Auditor | Claude Code (Claude Opus 5.5), a pedido del autor |

## 2. Alcance y método

### 2.1 Alcance
Código y configuración de la API (`src/auth/`, `src/common/`, `src/https-options.ts`, `main.ts`, el controlador de productos), `kong-gateway/` (`kong.yml`, `kong.cloud.yml`, `entrypoint.sh`, `Dockerfile`, `docker-compose.yml`), `render.yaml`, `.github/workflows/ci.yml`, `scripts/`, README, BITACORA y `docs/`. Comportamiento en local, en un clon limpio, en el CI y en los 2 servicios públicos.

### 2.2 Método
- **Clon limpio** del repositorio público en `%TEMP%\auditoria-p11`, fuera de `Downloads\1`, para que no influya ningún `node_modules` superior (R05). Se ejecutaron `npm ci`, `npm run lint`, `npm run build`, `npm audit --omit=dev`, las unitarias (`--runInBand`) y las e2e (`--runInBand --detectOpenHandles --forceExit`) contra la base `productos_p11_e2e` del contenedor `postgres-p11`.
- **Flujo local del README seguido al pie de la letra.** Se arrancó la API del clon en el `PORT=3000` de `.env.example` y Kong con el `kong.yml` y el `entrypoint.sh` del clon. Luego se ejecutó `verificar-seguridad.sh`.
- **Nube:** `verificar-seguridad.sh` y `.ps1`, más un script con `fetch` de Node (`docs/evidencia-nube.txt`). Se probaron las 7 variantes de token contra la API y contra Kong, `?jwt=`, la Admin API y Swagger. Además se hicieron **13 logins fallidos seguidos** por Kong y otros 13 directos a la API.
- **Revisión estática** de las validaciones de configuración, ejecutando las funciones compiladas (`dist/auth/auth.config.js`) con los valores de `.env.example`.
- Durante la auditoría no se cambió nada. Las correcciones van en la sección 12.

### 2.3 Fuera de alcance
- Los repositorios de las Prácticas 1 a 10, incluido `apisemana2`, y las auditorías anteriores en `au/`: son de solo lectura.
- Los logs de Render: no se usó la clave de API de Render, por decisión del autor. Quedan como comprobación del autor (P11-13).
- Pruebas de carga.

### 2.4 Severidad
- **Crítica:** rompe la entrega o expone secretos.
- **Alta:** impide desplegar o expone datos personales.
- **Media:** comportamiento incorrecto, una configuración insegura posible o una verificación poco fiable.
- **Baja:** inconsistencias menores o documentación.
- **Informativa:** decisión aceptada o límite conocido.

## 3. Resumen por severidad

| Severidad | Cantidad | IDs |
|---|---|---|
| Crítica | 0 | — |
| Alta | 0 | — |
| Media | 3 | P11-01, P11-02, P11-03 |
| Baja | 3 | P11-04, P11-05, P11-06 |
| Informativa | 10 | P11-07 … P11-16 |
| **Total** | **16** | Además, un falso negativo de `verificar-seguridad` en la nube (Cloudflare reescribe `Server`) se corrigió durante el despliegue, antes de esta auditoría, en `035234c` |

**Después de las correcciones (sección 12):** quedan abiertos 0 Críticos, 0 Altos, 0 Medios y 3 Bajos (P11-04, P11-05 y P11-06, que el autor decidió no corregir). Las Informativas se mantienen como decisiones aceptadas; se agrega P11-17.

Ningún hallazgo permite saltarse la autenticación ni la autorización. Todos los tokens manipulados se rechazan en local, en el CI y en la nube. Los hallazgos Medios son configuraciones inseguras *posibles* (P11-01), documentación que lleva a un fallo (P11-02) y defensa incompleta contra la fuerza bruta cuando se evita Kong (P11-03).

### Resultados de los comandos (clon limpio, `035234c`)

| Comando | Resultado |
|---|---|
| `npm ci` | 602 paquetes, sin errores |
| `npm run lint` (oxlint `--type-aware --deny-warnings`) | 0 advertencias |
| `npm run build` | ok |
| `npm audit --omit=dev` | 0 vulnerabilidades |
| `npm test -- --runInBand` | **83/83** (11 suites) |
| `npm run test:e2e -- --runInBand --detectOpenHandles --forceExit` | **41/41** (2 suites) |
| `verificar-seguridad.sh` con la API en el **3011** + Kong del clon (antes de la auditoría, `08a10d0`) | 11/11 PASS |
| `verificar-seguridad.sh` con la API en el **3000** de `.env.example`, como dice el README | **9/11**: la comprobación 11 da `HTTP 502` (ver P11-02). La 1 dio `000` en la primera petición, mientras la API terminaba de arrancar; no se repitió |
| `verificar-seguridad.sh` y `.ps1` contra la nube | **11/11 PASS** en los dos |

## 4. CI/CD

### 4.1 CI (GitHub Actions, `.github/workflows/ci.yml`)

| Aspecto | Estado |
|---|---|
| Disparadores | `push` a `main` y `pull_request`; `concurrency` cancela ejecuciones viejas |
| Runner y acciones | `ubuntu-24.04`, `actions/checkout@v5`, `actions/setup-node@v5`, Node 24 con caché de npm (R14, R15) |
| Permisos | `contents: read` |
| Job API | `npm ci`, lint, build, unitarias y e2e con Postgres 16 de servicio, `npm audit --omit=dev --audit-level=high` |
| Job Kong (`needs: api`) | secretos efímeros con `::add-mask::`; API + Kong con `docker compose`; comprueba que el secreto no está en el repo; `verificar-seguridad.sh` (11/11); construye la imagen de Render y comprueba `/kong-health` 200 y `/productos` 401; confirma que la imagen sin `JWT_SECRET` no arranca |
| Ejecuciones | `08a10d0`, `05fc339` y `035234c`: **success** las 3 |
| Pendiente | Imágenes sin versión fija: `postgres:16` y `kong:3.6` (P11-06) |

### 4.2 CD (Render, `render.yaml`)

| Aspecto | Estado |
|---|---|
| Servicios | `ajrm18-p11-productos-api` (node, `rootDir nestjs-productos-api`, `npm ci --include=dev && npm run build`, health `/api/v1/health`, `NODE_VERSION=24`) y `ajrm18-p11-kong` (docker, `rootDir kong-gateway`, health `/kong-health`) |
| Despliegue condicionado | `autoDeployTrigger: checksPass` en los dos (R04) |
| Secretos | `JWT_SECRET`, `ADMIN_PASSWORD`, `VIEWER_PASSWORD`, `DATABASE_URL` en la API y `JWT_SECRET` en Kong, todos con `sync: false`; `JWT_ISSUER` y `NODE_ENV=production` fijos |
| Base | Neon `practica-11`. La tabla la creó la migración (`synchronize` apagado en producción) y se cargaron por la API los mismos 3 productos de la base local (R26) |
| Kong en la nube | `read_timeout` de 90 s, `tls_verify` con las raíces de la P9, Admin API apagada (`KONG_ADMIN_LISTEN=off`), rate-limit por `CF-Connecting-IP` |
| Estado el 2026-12-07 | Los dos servicios despiertan (unos 30–40 s) y responden: health 200, `/kong-health` 200, `/productos` sin token 401 |

## 5. Hallazgos

### Media

#### P11-01 · La API arranca con el `JWT_SECRET` y las contraseñas de ejemplo de `.env.example`
- **Archivo y línea:** `nestjs-productos-api/src/auth/auth.config.ts` (`leerConfigJwt`, `leerConfigUsuarios`) y `nestjs-productos-api/.env.example:12,15,16`.
- **Tipo de verificación:** estática, ejecutando las funciones compiladas con los valores de `.env.example`.
- **Evidencia:** `leerConfigJwt` acepta `JWT_SECRET=CAMBIAME-esto-es-solo-un-ejemplo-de-al-menos-32-caracteres` (58 caracteres). `leerConfigUsuarios` acepta `CAMBIAME-clave-del-admin` y `CAMBIAME-clave-del-viewer`.
- **Causa:** la validación solo mira la presencia y la longitud. El valor de ejemplo cumple la longitud mínima a propósito, para que se vea "válido".
- **Impacto:** el README indica `copy .env.example .env`. Si alguien olvida cambiar los valores (o los copia a Render), la API arranca firmando con un secreto que está publicado en GitHub. Cualquiera puede fabricar un token `rol: admin` válido, que también pasaría Kong si comparte ese secreto. La configuración actual de la nube **no** está afectada: usa secretos generados al azar.
- **Recomendación:** rechazar al arrancar cualquier `JWT_SECRET`, `ADMIN_PASSWORD` o `VIEWER_PASSWORD` que contenga `CAMBIAME`, con el mismo estilo de mensaje de las otras validaciones. Agregar prueba unitaria.
- **Estado:** **Corregido** en `f603d77`. Verificado en local: con `.env.example` sin cambiar, la API termina con `JWT_SECRET tiene el valor de ejemplo de .env.example (CAMBIAME); pon un valor propio` (código de salida 1). Tres pruebas unitarias nuevas.

#### P11-02 · El flujo local del README no funciona con Kong: la API queda en el 3000 y Kong apunta al 3011
- **Archivo y línea:** `nestjs-productos-api/.env.example:7` (`PORT=3000`); `README.md` (secciones "Ejecutar en local", "Usar el token" y "Verificación", con `localhost:3000` y `-Kong http://localhost:8000`); `kong-gateway/kong.yml:12,46` (`http://host.docker.internal:3011/api/v1`).
- **Tipo de verificación:** dinámica. Se siguió el README desde el clon limpio.
- **Evidencia:** con la API en el 3000 y Kong local, `verificar-seguridad.sh http://localhost:3000/api/v1 http://localhost:8010` da `FAIL 11 … HTTP 401 origen=kong/3.6.1 … / HTTP 502`. Kong rechaza bien sin token, pero con un token válido no encuentra la API.
- **Causa:** el `kong.yml` local se escribió para el puerto propio de la práctica (3011, R13), y `.env.example` y el README conservan el 3000 de la Semana 7.
- **Impacto:** quien siga el README (el docente, o el autor en la demo) ve un 502 y un FAIL en la verificación local, aunque el código esté bien.
- **Recomendación:** `PORT=3011` en `.env.example` y usar `localhost:3011` en el README; o bien documentar que Kong local espera la API en el 3011.
- **Estado:** **Corregido** en `f603d77`. `PORT=3011` en `.env.example`, y el README y el README de la API usan `localhost:3011`. Verificado en local: API arrancada con el `PORT` de `.env.example` + Kong local → `verificar-seguridad.sh` **11 PASS, 0 FAIL**.

#### P11-03 · El límite de intentos de login solo existe en Kong, y la API de Render se puede llamar directamente
- **Archivo y línea:** `kong-gateway/kong.cloud.yml` (`auth-service`, `rate-limiting minute: 10`); `nestjs-productos-api/src/auth/auth.controller.ts` (sin límite propio); la URL pública `https://ajrm18-p11-productos-api.onrender.com`.
- **Tipo de verificación:** dinámica, en la nube.
- **Evidencia:**
  - **Por Kong:** 13 logins fallidos seguidos → 6 × 401 y después 7 × 429, con `x-ratelimit-limit-minute: 10`. El límite funciona; una primera corrida que cruzó el cambio de minuto dio 13 × 401, porque la ventana es fija.
  - **Directo a la API:** 13 × 401, sin 429.
- **Causa:** el freno contra la fuerza bruta se puso solo en el gateway. En Render cada servicio tiene su propia URL pública, así que Kong se puede evitar.
- **Impacto:** se pueden probar contraseñas contra `admin@curso.edu` a la velocidad que permita bcrypt (coste 12, unos 1,6 s por intento en Render free), sin límite. La autenticación de las demás rutas no se puede evitar: la API valida el JWT por su cuenta.
- **Recomendación:** un límite en la propia API para `POST /auth/login` (por ejemplo, `@nestjs/throttler` con 5–10 intentos por minuto y por IP, tomando `CF-Connecting-IP` en Render), o documentar la limitación como decisión aceptada.
- **Estado:** **Corregido** en `f603d77`. Se usó `LimiteLoginGuard` (sin dependencias nuevas, R16): 10 intentos por minuto y por IP (`LOGIN_LIMITE_POR_MINUTO`), con `CF-Connecting-IP` en Render; responde 429 con `Retry-After` y registra `auth.login.failed` con `motivo: limite_intentos`. Verificado con 5 pruebas unitarias, 2 e2e, en local (`401 ×6`, luego 429, porque `verificar-seguridad` ya había usado 4 intentos en ese minuto) y **en la nube contra la API directa: `401 ×10` y luego `429 ×2`, `Retry-After: 44`**. Queda el límite conocido P11-17.

### Baja

#### P11-04 · En producción se aceptan contraseñas de 1 carácter para los usuarios de prueba
- **Archivo y línea:** `nestjs-productos-api/src/auth/auth.config.ts` (`leerConfigUsuarios`).
- **Tipo de verificación:** estática. `leerConfigUsuarios` con `ADMIN_PASSWORD=a` y `VIEWER_PASSWORD=b` no lanza error.
- **Impacto:** un error al configurar Render deja al admin con una contraseña trivial; sumado a P11-03, se adivinaría en pocos intentos. Las contraseñas actuales de la nube son aleatorias de 24 caracteres.
- **Recomendación:** con `NODE_ENV=production`, exigir 12 caracteres o más (o rechazar al arrancar, igual que `JWT_SECRET`).
- **Estado:** abierto.

#### P11-05 · `docs/prevencion-auditorias-anteriores.md` describe controles que no existen o que cambiaron
- **Archivo y línea:** `docs/prevencion-auditorias-anteriores.md`, filas R22, R33 y R34.
- **Tipo de verificación:** estática, comparando con `scripts/verificar-seguridad.sh` y `render.yaml`.
- **Evidencia:**
  - **R22** dice que `verificar-seguridad` comprueba "la cabecera `Server: kong` del 401 del gateway y que el motivo quede en el log". El script no lee ningún log, y desde `035234c` usa `x-render-origin-server` y `X-Kong-Response-Latency`.
  - **R34** dice que "el Kong de Render usa su `/status`". En realidad usa `/kong-health` (`request-termination`).
  - **R33** dice "ningún endpoint de depuración", pero Swagger (`/api/docs`) es público en producción (es una decisión: ver P11-16).
- **Impacto:** la tabla de prevención promete controles que el lector no va a encontrar (el mismo tipo de fallo que P10-07).
- **Recomendación:** corregir las tres filas.
- **Estado:** abierto.

#### P11-06 · Imágenes de contenedor sin versión fija
- **Archivo y línea:**
  - `kong-gateway/Dockerfile:3` y `kong-gateway/docker-compose.yml` (`kong:3.6`);
  - `.github/workflows/ci.yml` (`postgres:16` en los dos jobs).
- **Tipo de verificación:** estática.
- **Impacto:** un nuevo parche de `kong:3.6` o `postgres:16` cambia la imagen sin que cambie el repositorio, y Render reconstruye con la que haya ese día. Es un fallo recurrente (P10-08).
- **Recomendación:** fijar la versión de parche: `kong:3.6.1`, que es la que se probó (ver la cabecera `kong/3.6.1` de las evidencias), y `postgres:16.x`. O fijar por digest.
- **Estado:** abierto.

### Informativa

| ID | Hallazgo | Decisión |
|---|---|---|
| P11-07 | Kong revela el motivo del rechazo ("Invalid signature", "Bad token; invalid alg", `{"exp":"token expired"}`), mientras que la API responde siempre "Token inválido o ausente" | Aceptado: son los mensajes estándar del plugin y no revelan datos de usuarios. Se documenta en `docs/evidencia-kong.txt` |
| P11-08 | La variante que solo cambia los bits de relleno del último carácter pasa Kong (bytes idénticos) y la rechaza la API (compara el texto base64url) | No es una falsificación: la firma real no cambia. Queda como corrección a la guía (BITACORA, sección 3, fila 1) |
| P11-09 | No hay cierre de sesión ni revocación: un token robado vale hasta 15 minutos | Fuera del alcance de la guía; el tiempo de vida corto mitiga el riesgo |
| P11-10 | Los usuarios viven en memoria (2 usuarios fijos, contraseñas por variable de entorno) | Lo pide la guía |
| P11-11 | El mismo `JWT_SECRET` se configura a mano en dos servicios de Render; si no coinciden, todo token válido da 401 en Kong, y rotarlo exige cambiar los dos a la vez | Documentado en `render.yaml` y en el README. La rotación no se pide |
| P11-12 | El `rate-limiting` de `/productos` no cuenta las peticiones sin token: el plugin `jwt` (prioridad 1450) responde 401 antes de que corra `rate-limiting` (910). En la nube, el 401 sin token no trae cabeceras `x-ratelimit-*` | Aceptado: son 401 baratos que Kong resuelve sin llamar a la API |
| P11-13 | Los logs de Render no los revisó el auditor (sin clave de API) | Pendiente del autor: buscar en el dashboard los `correlation_id` del final de `docs/evidencia-nube.txt`. Los de `login-mal`, `api-sin-token` y `viewer-delete` deben aparecer; el de `kong-sin-token` no debe aparecer |
| P11-14 | En este equipo `curl.exe` falla contra Render con `CRYPT_E_NO_REVOCATION_CHECK` (antivirus, R25) | La verificación usó un `.curlrc` temporal con `ssl-no-revoke` (el certificado se sigue verificando) y `fetch` de Node. No afecta a otros equipos ni al CI |
| P11-15 | `LoginDto` limita la contraseña a 72 **caracteres** con `@MaxLength(72)`, pero el límite de bcrypt es de 72 **bytes**: con caracteres multibyte, lo que pase de 72 bytes se ignora al comparar | Bajo impacto: las contraseñas las define el autor por variable de entorno. Se documenta |
| P11-16 | Swagger (`/api/docs`) es público en producción | Aceptado: es la documentación de la API que pide el curso; las operaciones siguen exigiendo token |
| P11-17 | (Surgió con la corrección de P11-03.) Kong llama a la API por su URL pública, así que la API ve la IP de salida de Kong: todos los logins que pasan por Kong comparten un único cupo de 10 por minuto en la API, además del límite de 10/min por cliente que aplica Kong | Aceptado para el uso del curso (pocos usuarios). Si hiciera falta más, se sube `LOGIN_LIMITE_POR_MINUTO` en Render |

## 6. Qué se comprobó sin problemas

- **Login:**
  - 200 con solo `{ access_token }`.
  - Cabecera `{"alg":"HS256","typ":"JWT"}`; payload `{ sub, rol, iat, exp, iss }` con `exp − iat = 900`.
  - Clave incorrecta y usuario inexistente dan el mismo 401 "Credenciales inválidas", en local, en el CI y en la nube.
- **`JWT_SECRET`:**
  - Sin valor por defecto: sin él, el módulo no compila (prueba unitaria). Con menos de 32 caracteres se rechaza.
  - En Kong no está en `kong.yml` ni en la imagen. La imagen sin `JWT_SECRET` no arranca (CI).
- **Enumeración de usuarios (R36):** `bcrypt.compare` se ejecuta también cuando el email no existe, contra un hash ficticio de igual coste (prueba unitaria).
- **Tokens manipulados.** Las 7 variantes dan 401 en la API, en local y en la nube:
  - firma en el medio;
  - último carácter (solo relleno y bit útil);
  - payload con `rol: admin`;
  - `alg: none`;
  - expirado (firmado con el secreto real de la nube);
  - sin token.

  En Kong, 6 de 7 se rechazan en el borde (`x-render-origin-server: kong/3.6.1`, `X-Kong-Response-Latency`). La de solo relleno la rechaza la API.
- **RBAC:**
  - El viewer recibe 403 en POST, PUT, PATCH y DELETE, también con un cuerpo inválido. El admin con un cuerpo inválido recibe 400.
  - El orden invertido de los guards da 403 incluso al admin (prueba con un controlador de prueba).
- **Auditoría:**
  - Una línea JSON por evento (`auth.login.success`, `auth.login.failed` con `motivo`, `auth.forbidden`, `auth.unauthorized`).
  - `correlation_id` entrante, validado con `^[\w.:-]{1,100}$`, o generado como `cid-<uuid>`, y devuelto en la respuesta.
  - 0 apariciones de `JWT_SECRET`, de las contraseñas, de `eyJ` o de `$2b$` en el log completo.
- **Kong:**
  - `?jwt=<token válido>` → 401 (`uri_param_names: []`).
  - `/auth/login` público, solo POST.
  - Admin API inaccesible en la nube (404 en `/consumers` y `/jwts`; `:8001` sin conexión).
  - El rate-limit del login funciona por Kong (429 después de 10 por minuto).
- **TLS (Paso 8):**
  - `certs/` está ignorado por git.
  - Con `HTTPS_ENABLED=true` y los archivos presentes escucha en el 3443: 200 con `-k` y error 60 sin `-k`.
  - Si falta un archivo, la API avisa y sigue en HTTP (prueba unitaria).
- **Producción:**
  - `synchronize` apagado y esquema creado por la migración en Neon.
  - SSL verificado hacia Neon (`rejectUnauthorized: true`).
  - `/api/v1/health` público.
  - Swagger con `securitySchemes.bearer`.
- **Secretos:**
  - `git log -p --all` sin ningún valor de `p11-local.env` ni de `p11-nube.env`, revisado antes de cada uno de los 5 push.
  - `.env.example` solo con valores `CAMBIAME`; nada de eso cambia P11-01.
- **Repositorios ajenos:** `apisemana2` y RentaFácil no se tocaron. Los contenedores ajenos solo se detuvieron (no se borraron) y se vuelven a arrancar al final.

## 7. Checklist de salida de la guía

| Ítem | Estado |
|---|---|
| Contenedores propios `postgres-p11` (5436) y `kong-p11`; línea base 200 sin token | ✔ `docs/evidencia-pasos-0-1.txt` |
| Dependencias instaladas con evidencia `npm ls` | ✔ |
| AuthModule / AuthService / AuthController / JwtStrategy / LoginDto | ✔ |
| Contraseñas por variable de entorno, bcrypt coste ≥ 10, la app falla si faltan | ✔ (coste 12; P11-01 y P11-04: no se rechazan los valores débiles o de ejemplo) |
| `JWT_SECRET` con `registerAsync` + `ConfigService`, sin valor por defecto, ≥ 32 caracteres | ✔ |
| Token de 15 min, HS256, `{sub, rol}`, `iss` | ✔ |
| Estrategia `algorithms ['HS256']`, `ignoreExpiration: false`, `validate → {id, rol}` | ✔ |
| Login: 401 "Credenciales inválidas" en los dos casos, hash ficticio, respuesta solo `{access_token}` | ✔ |
| Swagger `addBearerAuth` / `@ApiBearerAuth` | ✔ |
| Paso 3: `JwtAuthGuard` en los GET; health público | ✔ |
| Paso 4: tokens manipulados → 401 (`docs/evidencia-tokens.txt`) | ✔ |
| Paso 5: `@Roles` + `RolesGuard` (`getAllAndOverride`), prueba con los guards invertidos, 400 del pipe para el admin | ✔ |
| Paso 6: audit-logger JSON, 4 eventos, sin secretos, `correlation_id` (`docs/evidencia-logs.txt`) | ✔ |
| Paso 7: plugin `jwt` de Kong (`iss`, `exp`), secreto fuera de `kong.yml`, `/auth/login` sin plugin, 401 de Kong sin log en la API (`docs/evidencia-kong.txt`) | ✔ (vault probado y descartado: corrección a la guía) |
| Paso 8: TLS opcional (`docs/evidencia-tls.txt`) | ✔ |
| Paso 9: BITACORA, comparación (texto de Anthony), declaración de IA (campo manual), `verificar-seguridad` `.ps1` / `.sh` con 11 comprobaciones | ✔ (los textos de Anthony quedan en blanco a propósito) |
| Unitarias y e2e, CI `ubuntu-24.04` / v5 / Node 24 con job API y job Kong | ✔ |
| README con Mermaid, links, variables, token en Swagger, usuarios, correcciones, resultados y "Antes de la demo" | ✔ (P11-02: puerto local) |
| `render.yaml` con 2 servicios, `checksPass`, `sync: false` | ✔ |
| Neon `practica-11`, `migrationsRun`, `synchronize` apagado en producción | ✔ |
| Verificación en la nube (`docs/evidencia-nube.txt`) | ✔ 11/11 |

## 8. Pruebas a repetir tras las correcciones

1. `npm run lint`, `npm run build`, `npm test -- --runInBand` y `npm run test:e2e -- --runInBand --detectOpenHandles --forceExit`, con pruebas nuevas para P11-01, P11-03 y P11-04 si se corrigen.
2. Flujo local del README tal como queda escrito: `verificar-seguridad` debe dar 11/11 (P11-02).
3. CI en verde (los dos jobs) con las imágenes fijadas (P11-06).
4. En la nube, tras el despliegue automático (`checksPass`):
   - `verificar-seguridad` 11/11;
   - 13 logins fallidos directos a la API → 429 a partir del límite (P11-03).

## 9. Fallos recurrentes

| # | Fallo | Estado en la P11 | Comentario |
|---|---|---|---|
| R01 | `npm run lint` falla | ✔ No aparece | `bootstrap().catch` y lint en el CI |
| R02 | Sin pruebas reales | ✔ No aparece | 83 unitarias y 41 e2e con Postgres y JWT reales |
| R03 | CI sin lint ni pruebas | ✔ No aparece | Dos jobs, incluido Kong real |
| R04 | Render despliega aunque falle el CI | ✔ No aparece | `checksPass` en los dos servicios |
| R05 | Dependencias ocultas por el `node_modules` superior | ✔ No aparece | Clon limpio en `%TEMP%` en verde |
| R06 | Entradas inválidas que dan 500 | ✔ No aparece | `LoginDto` y pipe JSON Schema dan 400 |
| R07 | Errores que filtran detalles | ✔ No aparece en la API | Kong da motivos estándar (P11-07, Informativa) |
| R08 | Sin timeout hacia dependencias | ✔ No aparece | `read_timeout` de 90 s en Kong |
| R09 | Un fallo del backend tumba el servicio | ✔ No aparece | Configuración incompleta → no arranca, con un mensaje claro |
| R10 | Sin health | ✔ No aparece | `/api/v1/health` y `/kong-health` |
| R11 | `X-Powered-By` | ✔ No aparece | — |
| R12 | Hello World | ✔ No aparece | — |
| R13 | Puerto ocupado / puertos ajenos | ⚠ Parcial | Los puertos propios son correctos, pero el README mezcla el 3000 y el 3011 (P11-02) |
| R14 | Versiones de Node | ✔ No aparece | Node 24 en `engines`, el CI y Render |
| R15 | Acciones deprecadas | ✔ No aparece | — |
| R16 | Vulnerabilidades | ✔ No aparece | `npm audit` 0 |
| R17 | Secretos o URLs fijas | ✔ No aparece | Historia limpia; secreto de Kong por variable de entorno |
| R18 | Configuración insegura en producción | ⚠ Parcial | Se aceptan los valores de ejemplo y las contraseñas débiles (P11-01, P11-04) |
| R19 | Documentación desactualizada | ⚠ Parcial | P11-02 y P11-05 |
| R20 | Logs sin motivo | ✔ No aparece | `motivo` en cada evento |
| R21 | Accesibilidad | n/a | Solo Swagger |
| R22 | Verificación con falso positivo o negativo | ✔ Corregido antes de la auditoría | El falso negativo por Cloudflare se corrigió en `035234c` |
| R23 | Procesos huérfanos / base compartida | ✔ No aparece | Base y contenedores propios |
| R24 | Servicios dormidos | ✔ No aparece | "Antes de la demo" en el README; despiertan en 30–40 s |
| R25 | `curl.exe` y TLS en este equipo | ⚠ Persiste en el equipo | P11-14 (Informativa) |
| R26 | Datos inexistentes en la nube | ✔ No aparece | Neon cargada con los 3 productos |
| R27 | Log `success` antes de tiempo | ✔ No aparece | Después de firmar el token |
| R28 | Colas no durables | n/a | — |
| R29 | Dependencia de despliegues ajenos | ✔ No aparece | API, Kong y base propios |
| R30 | Pruebas solo con simulaciones | ✔ No aparece | Kong real en el CI |
| R31 | Correlation id fijo o inválido | ✔ No aparece | Validado y devuelto |
| R32 | Ids que desbordan | ✔ No aparece | Pipe de id; `sub` entero |
| R33 | Depuración activa en producción | ✔ No aparece | Swagger público por decisión (P11-16) |
| R34 | Healthcheck que miente | ✔ No aparece | Fila del documento desactualizada (P11-05) |
| R35 | Datos sensibles en logs | ✔ No aparece | 0 apariciones |
| R36 | Enumeración de usuarios | ✔ No aparece | Mismo mensaje y hash ficticio |
| R37 (nuevo) | Defensa solo en el gateway cuando el backend es público | ⚠ Aparece | P11-03 |

## 10. Cumplimiento paso a paso

| Paso | Cumplimiento | Evidencia |
|---|---|---|
| Fase 0 (prevención) | ✔ | `docs/prevencion-auditorias-anteriores.md` (P11-05) |
| 0 – 1 | ✔ | `docs/evidencia-pasos-0-1.txt` |
| 2 – 3 | ✔ | `src/auth/`, pruebas unitarias y e2e |
| 4 | ✔ | `docs/evidencia-tokens.txt` |
| 5 | ✔ | `roles.guard.spec.ts`, e2e |
| 6 | ✔ | `docs/evidencia-logs.txt` |
| 7 | ✔ | `docs/evidencia-kong.txt` |
| 8 | ✔ | `docs/evidencia-tls.txt` |
| 9 | ✔ | `BITACORA.md`, `scripts/verificar-seguridad.*` |
| Fase 2 (CI y README) | ✔ | 3 ejecuciones en verde |
| Fase 3 (nube) | ✔ | `docs/evidencia-nube.txt` (11/11) |

## 11. Conclusiones

La Práctica 11 cumple la guía de punta a punta. La autenticación y la autorización resisten todas las manipulaciones probadas, en la API y en Kong, en local, en el CI y en la nube, y no hay secretos en el repositorio ni en los logs.

Los tres hallazgos Medios no rompen la seguridad actual, pero la debilitan en escenarios realistas:
- **P11-01:** desplegar con los valores de ejemplo.
- **P11-02:** el README lleva a un 502 en la verificación local.
- **P11-03:** la fuerza bruta del login evitando Kong.

Los tres se corrigen con cambios pequeños y comprobables. Los Bajos son de mantenimiento (validación de contraseñas, documentación y versiones de imágenes).

## 12. Correcciones aplicadas tras la auditoría

El autor decidió corregir **solo los hallazgos Medios**. Los Bajos (P11-04, P11-05 y P11-06) quedan abiertos y documentados.

| ID | Severidad | Estado | Commit | Verificación |
|---|---|---|---|---|
| P11-01 | Media | Corregido | `f603d77` | 3 pruebas unitarias; la API no arranca con `.env.example` sin cambiar (código de salida 1, mensaje claro) |
| P11-02 | Media | Corregido | `f603d77` | Flujo del README con el `PORT` de `.env.example` + Kong local: `verificar-seguridad` 11/11 (antes 9/11 con 502) |
| P11-03 | Media | Corregido | `f603d77` | 5 unitarias + 2 e2e; local: 429 al pasar el límite, con `Retry-After` y evento de auditoría; nube, API directa: `401 ×10` y luego 429 |
| P11-04 | Baja | Abierto (decisión del autor) | — | — |
| P11-05 | Baja | Abierto (decisión del autor). Solo se agregó la fila R37 y la nota de P11-01 en R18 de la tabla de prevención | `f603d77` | — |
| P11-06 | Baja | Abierto (decisión del autor) | — | — |

Cambio adicional necesario: `test/jest-e2e.json` con `testTimeout: 30000`. La suite de seguridad, con la prueba nueva, superó en este equipo el límite por defecto de 5 s en el `beforeAll` (arrancar `AppModule` con la base real y dos logins).

### Informativas que no se corrigen
P11-07 a P11-17, por las razones de la tabla de la sección 5. P11-13 sigue pendiente del autor: revisar los logs de Render.

### Pruebas repetidas tras las correcciones (`f603d77`)

| Prueba | Resultado |
|---|---|
| `npm run lint` / `npm run build` | sin advertencias / ok |
| `npm test -- --runInBand` | **91/91** (12 suites) |
| `npm run test:e2e -- --runInBand --detectOpenHandles --forceExit` | **43/43** |
| CI de `f603d77` (job API y job Kong) | **success** |
| Despliegue automático en Render (`checksPass`) | Nueva versión en línea a las 22:12 UTC del 2026-12-07 (Swagger documenta el 429 del login) |
| `verificar-seguridad.sh` y `.ps1` contra la nube | **11 PASS, 0 FAIL** en los dos |
| 12 logins fallidos directos a la API en Render | `401 ×10`, luego `429 ×2` |

