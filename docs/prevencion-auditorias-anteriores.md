# Prevención de fallos de auditorías anteriores (Prácticas 1 a 10)

Fuente: `otel-jaeger-practica-10/docs/prevencion-auditorias-anteriores.md` (R01 a R30, consolidado de las Prácticas 1 a 9) y los hallazgos de la remediación de las Prácticas 1 a 10. Los archivos de `au\` son de solo lectura.
Criterio: hallazgos que aparecen en dos o más auditorías, o con severidad Media o mayor. R01 a R30 vienen de la P10. R31 a R36 se agregan a partir de la remediación previa a esta práctica y del tema de seguridad de la P11.

| # | Fallo | Auditorías donde apareció | Cómo se previene en la Práctica 11 |
|---|---|---|---|
| R01 | `npm run lint` falla (promesa sin manejar de `bootstrap()`) | P1-04, P2, P3-03, P4-09 | `bootstrap().catch(...)` + `process.exit(1)` en `main.ts`; `npm run lint` (oxlint `--type-aware --deny-warnings`) en el CI |
| R02 | Sin pruebas, pruebas de plantilla o `--passWithNoTests` | P1-08, P2-06, P3-03, P4-02, P5-05 | Pruebas reales de cada pieza de seguridad: `auth.config`, `AuthService`, `JwtAuthGuard`, `RolesGuard` (incluido el orden invertido de los guards), `audit-logger` y `correlation-id`; e2e `seguridad.e2e-spec.ts` con login, 401, 403, tokens manipulados y logs sin secretos |
| R03 | CI inexistente o sin lint ni pruebas | P3-03, P4-03, P5-05 | `.github/workflows/ci.yml`: job API (lint, build, unitarias y e2e contra un Postgres de servicio) y job Kong (configuración declarativa validada y plugin `jwt` probado con tokens reales) |
| R04 | Render despliega aunque el CI falle; `main` sin protección | P3-07, P5-05, P6-04, P7-10, P8-07, P9-13 | `autoDeployTrigger: checksPass` en los dos servicios de `render.yaml` |
| R05 | Dependencias ocultas por el `node_modules` de `Downloads\1` | P2-09, P8-17 | `npm ci` y `scripts/verificar-seguridad` desde un clon limpio en `%TEMP%` y en `ubuntu-24.04`; `npm ls` de las dependencias nuevas en `docs/evidencia-pasos-0-1.txt` |
| R06 | Entradas inválidas que provocan 500 | P1-01, P2-01..03, P3-01/02, P4-04/05, P5-07 | `LoginDto` con `ValidationPipe` (email válido, password de 1 a 72 caracteres, el límite de bcrypt); el pipe JSON Schema de productos sigue respondiendo 400 al admin |
| R07 | Errores que filtran detalles internos (pila, rutas) | P5-01, P3-17, P6-01, P8-04 | Mensajes fijos: "Credenciales inválidas" (los dos casos de login), "Token inválido o ausente" (401) y "No tienes permiso para esta operación" (403); el motivo real solo va al log de auditoría |
| R08 | Sin timeout hacia una dependencia | P5-02 | Kong con `read_timeout` de 90 s hacia la API de Render (que puede estar dormida); la API no llama a servicios externos para autenticar |
| R09 | Un fallo del backend tumba el servicio | P3-06, P4-01 | Una configuración incompleta falla al arrancar con un mensaje claro (falta `JWT_SECRET` o contraseñas) en lugar de arrancar sin seguridad |
| R10 | Sin endpoint de salud ni `healthCheckPath` | P3-06, P4-11, P5-08 | `/api/v1/health` público (sin token) y `healthCheckPath` en Render; la prueba e2e comprueba que sigue respondiendo 200 sin `Authorization` |
| R11 | `X-Powered-By` y sin cabeceras de seguridad | P3-15, P4-14, P5-10 | Se conservan `disable('x-powered-by')` y `nosniff` de `configurarApp`; Swagger documenta el esquema Bearer |
| R12 | Endpoint de plantilla "Hello World!" | P1-06, P5-10 | No existe (se comprueba con `git ls-files` en la auditoría) |
| R13 | Puerto ocupado: rechazo sin manejar o pila completa | P4-09, P5-15 | `bootstrap().catch` con una línea; puertos propios: API 3011, TLS 3443, Postgres 5436, Kong 8010/8011 |
| R14 | Versiones de Node desalineadas, sin `engines`, `npm install` en el build | P3-08, P5-09, P8-06 | `engines: node >=24`, `.nvmrc`, Node 24 en el CI y `NODE_VERSION=24` en Render; build `npm ci --include=dev && npm run build` |
| R15 | Acciones de GitHub deprecadas / `ubuntu-latest` | P3-16, P4-13 | `ubuntu-24.04`, `actions/checkout@v5`, `actions/setup-node@v5` |
| R16 | Vulnerabilidades por dependencias sin uso | P4-18, P5-14, P6-03, P8-11, P9-14 | Solo las dependencias que pide la guía (`@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt`, `bcrypt` y sus tipos); `npm audit --omit=dev` en la auditoría |
| R17 | Secretos o URLs fijas | P5-06, P9-03 (y P1-10…P9-18 como control) | `JWT_SECRET` (≥ 32 caracteres, sin valor por defecto), `ADMIN_PASSWORD`, `VIEWER_PASSWORD` y `DATABASE_URL` solo por variable de entorno (`sync: false`); el secreto del consumer de Kong tampoco está en `kong.yml`; `.env.example` con valores `CAMBIAME`; `git log -p --all` revisado antes de cada push |
| R18 | Configuración insegura en producción | P3-04, P5-04, P8-09, P9-05/10 | `synchronize` apagado y `migrationsRun` en producción; tokens de 15 min, HS256 fijo y `iss` verificado; Admin API de Kong sin exponer; la API no arranca con los valores `CAMBIAME` de `.env.example` (P11-01) |
| R19 | Documentación desactualizada o con marcadores | P1-07, P3-09, P4-06, P5-11 | README y BITACORA con links reales, correcciones a la guía y resultados medidos; la comparación y el campo manual de la declaración de IA quedan para Anthony, marcados como tales |
| R20 | Logs de error ruidosos o sin motivo | P3-17, P5-08, P6-02, P7-09, P8-08 | Una línea JSON por evento de seguridad con `motivo` (`firma_invalida`, `token_expirado`, `sin_firma`, `rol_insuficiente`, `password_incorrecta`…) |
| R21 | Accesibilidad / favicon | P1-03, P4-08, P4-14 | No aplica: la única interfaz es Swagger UI |
| R22 | Script de verificación que da falso positivo (solo mira el código HTTP) | P9-02 | `verificar-seguridad` comprueba también el cuerpo (solo `access_token`), el `alg` y el `exp` del token, la cabecera `Server: kong` del 401 del gateway y que el motivo quede en el log |
| R23 | Procesos `node` huérfanos y datos de prueba en una base compartida | P9 sección 2.2, P9-20 | Contenedor propio `postgres-p11` (5436) con bases `productos_p11` y `productos_p11_e2e`; los procesos se apagan por puerto al terminar cada paso |
| R24 | Servicios de Render dormidos que no despiertan | P7-08, P8-10, P9-08 | Sección "Antes de la demo" en el README: despertar la API y Kong con `/health` antes de probar |
| R25 | `curl` de Git Bash / `curl.exe` sin TLS en este equipo (Kaspersky) | P6, P7, P8, P9-20 | Ejemplos con `curl.exe`; la verificación contra la nube se repite con `fetch` de Node si `curl.exe` falla por TLS |
| R26 | Datos que no existen en la nube (id 1 en Neon) | P9-12 | La base `practica-11` de Neon se carga con los mismos productos; los links y pruebas usan ids comprobados |
| R27 | Log `success` antes de confirmar la operación | P7-05 | `auth.login.success` se registra después de firmar el token, no antes de validar la contraseña |
| R28 | Pérdida de mensajes por colas no durables | P7-01 | No aplica: la P11 no usa colas |
| R29 | Dependencia encadenada a un despliegue ajeno | P5-16, P9-03 | La P11 tiene su propia API, su propio Kong y su propia base en Neon; no reutiliza los servicios de la P9 |
| R30 | Cobertura sin umbral / pruebas solo con dependencias simuladas | P7-15, P8-12, P9-14 | Las e2e usan Postgres real y JWT reales; el job Kong del CI prueba el plugin `jwt` con un Kong real |
| R31 | Identificador de correlación fijo, inválido o no devuelto | P9-06 | Se usa el `X-Correlation-Id` entrante solo si cumple `^[\w.:-]{1,100}$`; si no, se genera `cid-<uuid>`; siempre se devuelve en la respuesta |
| R32 | Ids que se truncan o desbordan el entero de Postgres | P1-05, P4-05 | Se mantiene el pipe de id (1..2147483647) en las rutas protegidas; `sub` del token se valida como entero |
| R33 | Funciones de depuración activas en producción (reflexión, Swagger abierto, pilas) | P4-07, P6-01 | `HTTPS_ENABLED` solo con certificados presentes; ningún endpoint de depuración; el admin de Kong no se publica |
| R34 | Healthcheck que miente (responde OK sin comprobar dependencias) | P7-07 | `/api/v1/health` responde desde la misma app que valida tokens; el Kong de Render usa su `/status` |
| R35 | Datos sensibles en logs | (nuevo en la P11) | `limpiarCampos` descarta las claves `password`, `token`, `authorization`, `secret`… y los valores con forma de JWT, `Bearer` o hash bcrypt; prueba unitaria y e2e |
| R36 | Enumeración de usuarios por mensaje o tiempo | (nuevo en la P11) | Mismo 401 y mismo mensaje en los dos fallos; `bcrypt.compare` contra un hash ficticio cuando el email no existe |
| R37 | Defensa solo en el gateway cuando el backend también es público | P11-03 | Límite de intentos de login en la propia API (`LimiteLoginGuard`, 10/min por IP, `CF-Connecting-IP` en Render) además del de Kong |

## Hechos de la API verificados antes de empezar

| Afirmación | Comprobación | Resultado |
|---|---|---|
| "NestJS 12 es solo ESM" (tabla R14 de la P10) | `package.json` de la API sin `"type": "module"`, `tsconfig` con `module: nodenext`, `dist/main.js` con `require(...)` | **Corrección**: la API compila a CommonJS; `bcrypt` y `passport-jwt` se importan con `import * as` sin problemas (ver `docs/evidencia-pasos-0-1.txt`) |
| La API base es la de la Semana 7 (JSON Schema) | Copia de `apisemana2` (`nestjs-productos-api`) solo con los archivos versionados | Se conserva el pipe JSON Schema; la P11 no toca ese repositorio |
| Línea base sin seguridad | `GET /api/v1/productos` sin token, directo y por Kong | 200 en los dos casos (`docs/evidencia-pasos-0-1.txt`) |
