# Bitácora — Práctica 11 (Semana 11 · Seguridad: JWT + RBAC)

Integración de Sistemas · PUCE · Autor: Anthony Rosero (`ajrm18`)

Base: la API de Productos de la Semana 7 (`nestjs-productos-api`, copiada de `ajrm18/apisemana2` sin tocar ese repositorio) y la ruta de productos del Kong de la Práctica 9 (sin el BFF).

## 1. Resumen de lo construido

| Paso | Qué se hizo | Dónde |
|---|---|---|
| 0 | Contenedores propios `postgres-p11` (5436) y `kong-p11` (8010/8011); línea base: `GET /productos` respondía 200 sin token (directo y por Kong) | `docs/evidencia-pasos-0-1.txt` |
| 1 | Dependencias `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt`, `bcrypt` (+ tipos) | `docs/evidencia-pasos-0-1.txt` (`npm ls`) |
| 2 | `AuthModule`, `AuthService`, `AuthController`, `JwtStrategy`, `LoginDto`. Usuarios `admin@curso.edu` y `viewer@curso.edu`; contraseñas por `ADMIN_PASSWORD` / `VIEWER_PASSWORD`, guardadas solo como hash bcrypt (coste 12). `JWT_SECRET` por `registerAsync` + `ConfigService`, sin valor por defecto y de 32 caracteres o más. Token HS256 de 15 min con `{ sub, rol }` e `iss` | `src/auth/` |
| 3 | `JwtAuthGuard` en `GET /productos` y `GET /productos/:id`; `/health` sigue público | `productos.controller.ts` |
| 4 | Tokens manipulados (firma en el medio, último carácter, payload `rol: admin`, `alg: none`, expirado): todos 401 | `docs/evidencia-tokens.txt` |
| 5 | `@Roles('admin')` + `RolesGuard` (`getAllAndOverride`) en POST, PUT, PATCH y DELETE: viewer 403, admin pasa y el pipe sigue validando (400) | `src/auth/roles.*` |
| 6 | Auditoría: una línea JSON por evento (`auth.login.success`, `auth.login.failed` con `motivo`, `auth.forbidden`, `auth.unauthorized`) con `correlation_id` entrante o `cid-<uuid>`; sin secretos en el log | `src/common/audit-logger.ts`, `docs/evidencia-logs.txt` |
| 7 | Kong: plugin `jwt` en `/productos` (`key_claim_name: iss`, `claims_to_verify: [exp]`, token solo en `Authorization`), `/auth/login` sin plugin, consumer HS256. El secreto no está en `kong.yml` | `kong-gateway/`, `docs/evidencia-kong.txt` |
| 8 | TLS opcional: certificado autofirmado (openssl) en `certs/` (ignorado por git); `httpsOptions` solo con `HTTPS_ENABLED=true` y los dos archivos presentes; puerto 3443 | `src/https-options.ts`, `docs/evidencia-tls.txt` |
| 9 | Esta bitácora y `scripts/verificar-seguridad.ps1` / `.sh` (11 comprobaciones PASS/FAIL) | `scripts/` |

## 2. Evidencia y resultados

| # | Comprobación | Resultado |
|---|---|---|
| 1 | `npm run lint` (oxlint `--type-aware --deny-warnings`) | sin advertencias |
| 2 | `npm test -- --runInBand` | **83/83** (11 suites) |
| 3 | `npm run test:e2e -- --runInBand --detectOpenHandles --forceExit` (Postgres real) | **41/41** (2 suites: contrato y seguridad) |
| 4 | Paso 4 contra la API: 7 variantes manipuladas | 401 todas, con su motivo en el log (`firma_invalida`, `sin_firma`, `token_expirado`, `sin_token`) |
| 5 | Paso 4 a través de Kong | 401 todas; 6 de ellas con `Server: kong/3.6.1` (no llegan a la API) |
| 6 | Paso 6: búsqueda de `JWT_SECRET`, contraseñas, `eyJ` y `$2b$` en el log de la API | 0 apariciones |
| 7 | Paso 8: `curl.exe -k https://localhost:3443/api/v1/health` / sin `-k` | 200 / error 60 (`SEC_E_UNTRUSTED_ROOT`) |
| 8 | `scripts/verificar-seguridad.sh` local (API 3011 + Kong 8010) | **11 PASS, 0 FAIL** |
| 9 | `scripts/verificar-seguridad.ps1` local (PowerShell 5.1) | **11 PASS, 0 FAIL** |
| 10 | `npm audit --omit=dev --audit-level=high` | 0 vulnerabilidades |

Los resultados del clon limpio, del CI y de la nube se agregan en la sección 6.

## 3. Correcciones y precisiones a la guía

| # | Lo que dice o supone la guía | Lo que se midió | Qué se hizo |
|---|---|---|---|
| 1 | Alterar el **último** carácter de la firma para probar un token manipulado | Una firma HS256 son 32 bytes = 43 caracteres base64url; el último solo aporta 4 bits útiles y 2 de relleno. Si cambia solo el relleno, la firma decodificada es idéntica: **Kong la deja pasar** (compara bytes). La API la rechaza porque `jsonwebtoken` compara el texto | La prueba válida cambia un carácter **del medio**; las dos variantes quedan documentadas en `docs/evidencia-kong.txt` |
| 2 | Poner el secreto del consumer de Kong como `{vault://env/...}` | En Kong 3.6 `jwt_secrets.secret` no es *referenceable*: la Admin API guarda el texto literal y **todo token válido da 401 "Invalid signature"** | `kong.yml` es una plantilla con `__JWT_SECRET__`; `entrypoint.sh` lo reemplaza desde la variable `JWT_SECRET` dentro del contenedor |
| 3 | NestJS 12 es solo ESM (supuesto heredado de la tabla R14 de la P10) | La API compila a **CommonJS** (`module: nodenext` sin `"type": "module"`) | `bcrypt` y `passport-jwt` se importan con `import * as`; corregido en `docs/prevencion-auditorias-anteriores.md` |
| 4 | `@UseGuards(JwtAuthGuard)` basta en cualquier módulo | Con `@nestjs/passport` 12 el guard necesita `AuthModuleOptions`: sin `PassportModule.register({ defaultStrategy: 'jwt' })` en el módulo que lo usa, Nest no arranca (`UnknownDependenciesException`) | Se importa `PassportModule.register(...)` en `AuthModule` y en `ProductosModule` |
| 5 | El orden de los guards no importa | `@UseGuards(RolesGuard, JwtAuthGuard)` evalúa los roles antes de que exista `req.user`: **403 incluso para el admin** | Siempre `@UseGuards(JwtAuthGuard, RolesGuard)`; prueba con el orden invertido en `roles.guard.spec.ts` |
| 6 | El login con `@Post()` | Nest responde 201 por defecto en un POST | `@HttpCode(200)` en `POST /auth/login` |
| 7 | El plugin `jwt` de Kong con la configuración mínima | Por defecto también acepta el token en `?jwt=` (queda en logs e historiales) | `uri_param_names: []` y `cookie_names: []`; probado: `?jwt=<token válido>` → 401 |
| 8 | Guards y pipe de validación | Los guards corren antes que los pipes: un viewer con cuerpo inválido recibe **403**, no 400; el admin con cuerpo inválido recibe 400 | Probado en la e2e y en `verificar-seguridad` (comprobaciones 9 y 10) |
| 9 | Pruebas con bcrypt de coste ≥ 10 | En este equipo (6 GB de RAM) Jest en paralelo se quedó sin memoria | Coste 12 en producción; `BCRYPT_COST=4` solo con `NODE_ENV=test`; Jest con `--runInBand` |

## 4. Comparación JWT+RBAC vs class-validator (S2) vs JSON Schema (S7) — la redacta Anthony

Hechos medidos en esta API (para apoyar la redacción):

| Aspecto | JWT + RBAC (S11) | class-validator (S2) | JSON Schema / ajv (S7) |
|---|---|---|---|
| Pregunta que responde | ¿Quién llama y qué puede hacer? | ¿El cuerpo tiene la forma correcta? (DTO en TypeScript) | ¿El cuerpo cumple el contrato publicado? (esquema JSON) |
| Dónde corre en Nest | Guards (`JwtAuthGuard`, `RolesGuard`), antes que los pipes | `ValidationPipe` | Pipe propio (`json-schema-validation.pipe.ts`) |
| Código cuando falla | 401 (sin token o token inválido) / 403 (rol insuficiente) | 400 | 400 |
| Ejemplo en esta API | viewer + `POST /productos` → 403 | `LoginDto` con email inválido → 400 | admin + `POST /productos` con `nombre: ""` → 400 |
| Dónde vive la regla | Código (`@Roles`) + secreto en variables de entorno + Kong | Decoradores en la clase DTO | Archivo `.json` versionado (v1, v2, v3-breaking) |
| Se puede aplicar en el gateway | Sí: Kong rechaza token ausente, mal firmado o vencido; los roles los decide la API | No | Posible, pero en esta práctica no se hace |

Texto de Anthony:

> _(espacio para la comparación redactada por Anthony)_

## 5. Declaración de uso de IA

- Herramienta: Claude Code (modelo Claude Opus 5.5), usado desde la terminal en este equipo.
- Uso: generó el código de autenticación, autorización y auditoría, las pruebas, la configuración de Kong, los scripts de verificación, el CI, el Blueprint de Render y los borradores de esta bitácora y del README. También ejecutó las pruebas y recogió la evidencia.
- Revisión: todos los resultados que aparecen en este documento se midieron con los comandos indicados; nada se copió de la guía sin comprobarlo.
- Lo que no hizo la IA: la comparación de la sección 4 y el campo siguiente.

Campo manual (lo completa Anthony: qué revisó, qué cambió y qué aprendió):

> _(pendiente de Anthony)_

## 6. Clon limpio, CI y nube

### 6.1 Clon limpio en `%TEMP%` (fuera de `Downloads\1`, sin el `node_modules` compartido)

| Paso | Resultado |
|---|---|
| `git clone https://github.com/ajrm18/jwt-rbac-practica-11` en `%TEMP%\p11-clon` | ok |
| `npm ci` | 602 paquetes, sin errores |
| `npm run lint` / `npm run build` | sin advertencias / `dist/main.js` generado |
| `npm test -- --runInBand` | **83/83** |
| API del clon (3011) + Kong con `kong.yml` y `entrypoint.sh` del clon (8010) + `verificar-seguridad.sh` | **11 PASS, 0 FAIL** |

### 6.2 CI de GitHub Actions (`.github/workflows/ci.yml`)

Primera ejecución sobre `08a10d0`: **success** en los dos jobs.

| Job | Pasos | Resultado |
|---|---|---|
| API | `npm ci`, lint, build, unitarias, e2e con Postgres 16 de servicio, `npm audit --omit=dev` | 83/83 unitarias, 41/41 e2e, 0 vulnerabilidades |
| Kong | secretos efímeros enmascarados, API + Kong con `docker compose`, `verificar-seguridad.sh`, imagen de Render construida y probada (`/kong-health` 200, `/productos` 401 sin token), imagen sin `JWT_SECRET` que no arranca | **11 PASS, 0 FAIL** |

### 6.3 Nube (Render + Neon)

Blueprint `practica-11` con dos servicios (`ajrm18-p11-productos-api`, `ajrm18-p11-kong`) y Neon `practica-11`. Detalle en `docs/evidencia-nube.txt`.

| Comprobación | Resultado |
|---|---|
| Health de la API / `/kong-health` | 200 / 200 |
| Esquema en Neon | creado por la migración (`synchronize` apagado); se cargaron por la API los mismos 3 productos que en local |
| Swagger en la nube | `securitySchemes.bearer` (http, bearer, JWT) |
| Token de la nube | `{"alg":"HS256"}`, `sub`, `rol`, `iss=productos-api-p11`, `exp-iat=900` |
| 7 variantes manipuladas contra la API | 401 todas |
| 7 variantes contra Kong | 401 todas; 6 generadas por Kong (`x-render-origin-server: kong/3.6.1`) y la de solo relleno rechazada por la API (`via: kong`) |
| `?jwt=<token>` en Kong / Admin API (`/consumers`, `:8001`) | 401 / 404 y sin conexión |
| `verificar-seguridad.sh` y `.ps1` contra la nube | **11 PASS, 0 FAIL** en los dos |

Corrección encontrada en la nube: Render pasa por Cloudflare, que cambia la cabecera `Server` a `cloudflare` y deja la original en `x-render-origin-server`. La comprobación 11 dio FAIL aunque Kong respondió bien (falso negativo). El script ahora acepta esa cabecera y exige `X-Kong-Response-Latency`, que Kong solo pone en sus propias respuestas.

Pendiente de Anthony: buscar en los logs de Render los `correlation_id` listados al final de `docs/evidencia-nube.txt`. No se usó la clave de API de Render.

## 7. Auditoría y correcciones

Informe completo: [docs/AUDITORIA_PRACTICA_11.md](docs/AUDITORIA_PRACTICA_11.md) (copia de `au\AUDITORIA_PRACTICA_11.md`). Hay 16 hallazgos (0 Críticos, 0 Altos, 3 Medios, 3 Bajos y 10 Informativos), más un Informativo nuevo (P11-17) que surgió con la corrección de P11-03.

| ID | Corrección (`f603d77`) | Verificación |
|---|---|---|
| P11-01 | La API no arranca con los valores `CAMBIAME` de `.env.example` | Prueba unitaria; arranque con `.env.example` sin cambiar → error claro y código 1 |
| P11-02 | `PORT=3011` en `.env.example` y en el README (donde Kong local espera la API) | Flujo del README + Kong local: 11/11 |
| P11-03 | Límite de 10 logins por minuto y por IP en la propia API (429 + `Retry-After` + `auth.login.failed` con motivo `limite_intentos`) | Unitarias y e2e; en Render, API directa: `401 ×10` y luego 429 |

Los Bajos (P11-04, P11-05 y P11-06) quedan abiertos por decisión del autor. Tras las correcciones: unitarias 91/91, e2e 43/43, CI en verde y `verificar-seguridad` 11/11 contra la nube.
