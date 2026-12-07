# Práctica 11 — Seguridad: JWT + RBAC sobre nestjs-productos-api

Integración de Sistemas · PUCE · Semana 11 · Anthony Rosero (`ajrm18`)

La API de Productos (Semana 7) ahora exige un **JWT HS256 de 15 minutos** para leer y el **rol `admin`** para escribir. Kong rechaza en el borde los tokens ausentes, mal firmados o vencidos, y cada evento de seguridad queda en el log como una línea JSON con su `correlation_id`.

## Links

| Recurso | URL |
|---|---|
| Repositorio | https://github.com/ajrm18/jwt-rbac-practica-11 |
| API en Render (Swagger) | https://ajrm18-p11-productos-api.onrender.com/api/docs |
| Health de la API | https://ajrm18-p11-productos-api.onrender.com/api/v1/health |
| Kong en Render | https://ajrm18-p11-kong.onrender.com/productos (necesita token) |
| Bitácora | [BITACORA.md](BITACORA.md) |
| Prevención de fallos anteriores | [docs/prevencion-auditorias-anteriores.md](docs/prevencion-auditorias-anteriores.md) |

## Arquitectura

```mermaid
flowchart LR
  C[Cliente<br/>curl.exe / Swagger] -->|POST /auth/login| K
  C -->|GET /productos<br/>Authorization: Bearer| K
  subgraph K[Kong 3.6 DB-less]
    L[/auth/login<br/>sin plugin jwt/]
    P[/productos<br/>plugin jwt: iss + exp/]
  end
  P -->|token ausente, firma mala o vencido| X[401 Server: kong<br/>no llega a la API]
  L --> A
  P -->|token válido| A
  subgraph A[API NestJS 12]
    G1[JwtAuthGuard<br/>HS256, iss, exp] --> G2[RolesGuard<br/>@Roles admin]
    G2 --> V[Pipe JSON Schema]
    V --> S[ProductosService]
  end
  S --> DB[(PostgreSQL / Neon)]
  A -. una línea JSON por evento .-> LOG[[stdout: auth.login.success / failed,<br/>auth.unauthorized, auth.forbidden]]
```

| Ruta | Sin token | viewer | admin |
|---|---|---|---|
| `GET /api/v1/health` | 200 | 200 | 200 |
| `POST /api/v1/auth/login` | 200 (`{ access_token }`), 401 "Credenciales inválidas" o 429 tras 10 intentos por minuto desde la misma IP | — | — |
| `GET /api/v1/productos`, `GET /api/v1/productos/:id` | 401 | 200 | 200 |
| `POST`, `PUT`, `PATCH`, `DELETE /api/v1/productos…` | 401 | 403 | 201 / 200 / 204 (o 400 si el cuerpo no cumple el esquema) |

## Usuarios de prueba

| Email | Rol |
|---|---|
| `admin@curso.edu` | admin |
| `viewer@curso.edu` | viewer |

La contraseña se entrega aparte: no está en el repositorio. Cada entorno la define con `ADMIN_PASSWORD` y `VIEWER_PASSWORD`.

## Variables de entorno

| Variable | Obligatoria | Uso |
|---|---|---|
| `DATABASE_URL` | sí | PostgreSQL (local `postgresql://postgres:postgres@127.0.0.1:5436/productos_p11`; Neon en la nube) |
| `JWT_SECRET` | sí | Secreto HS256, **32 caracteres o más**, sin valor por defecto: sin él la API no arranca. El mismo valor va en Kong |
| `ADMIN_PASSWORD`, `VIEWER_PASSWORD` | sí | Contraseñas de los usuarios de prueba (se guardan solo como hash bcrypt, coste 12) |
| `JWT_ISSUER` | no | Claim `iss` (por defecto `productos-api-p11`); Kong busca el consumer por este valor |
| `NODE_ENV` | no | `production` apaga `synchronize` y exige TLS hacia la base |
| `PORT` | no | Puerto HTTP. `.env.example` trae **3011**, que es donde Kong local (`kong-gateway/kong.yml`) busca la API; sin la variable, la API usa 3000 |
| `LOGIN_LIMITE_POR_MINUTO` | no | Intentos de login por IP y por minuto en la propia API (10 por defecto). Kong tiene además su propio límite de 10/min |
| `HTTPS_ENABLED`, `HTTPS_PORT`, `TLS_KEY_PATH`, `TLS_CERT_PATH` | no | Paso 8 (TLS local opcional, puerto 3443) |

Para generar un `JWT_SECRET`:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

## Ejecutar en local

```powershell
docker run -d --name postgres-p11 -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:5436:5432 postgres:16
docker exec postgres-p11 psql -U postgres -c "create database productos_p11"
cd nestjs-productos-api
copy .env.example .env        # cambiar TODOS los valores CAMBIAME
npm ci
npm run build
npm run start:prod
```

Kong local (necesita el mismo `JWT_SECRET` de la API en el entorno):

```powershell
cd kong-gateway
$env:JWT_SECRET = '...el mismo valor del .env de la API...'
docker compose up -d          # proxy en http://localhost:8000
```

## Usar el token

```powershell
'{"email":"viewer@curso.edu","password":"LA_CLAVE"}' | Out-File -Encoding ascii login.json
curl.exe -s -X POST http://localhost:3011/api/v1/auth/login -H "Content-Type: application/json" --data-binary "@login.json"
curl.exe -s http://localhost:3011/api/v1/productos -H "Authorization: Bearer EL_TOKEN"
Remove-Item login.json
```

**En Swagger** (`/api/docs`): ejecutar `POST /auth/login`, copiar solo el valor de `access_token`, pulsar **Authorize** y pegarlo sin la palabra `Bearer`. El token dura 15 minutos; después hay que volver a hacer login.

## Verificación

```powershell
$env:ADMIN_PASSWORD = '...'; $env:VIEWER_PASSWORD = '...'
.\scripts\verificar-seguridad.ps1 -Api http://localhost:3011/api/v1 -Kong http://localhost:8000
.\scripts\verificar-seguridad.ps1 -Api https://ajrm18-p11-productos-api.onrender.com/api/v1 -Kong https://ajrm18-p11-kong.onrender.com
```

`bash scripts/verificar-seguridad.sh <URL_API> <URL_KONG>` hace lo mismo en Linux y Git Bash. Son 11 comprobaciones: health público, 401 sin token, mismo 401 en los dos fallos de login, token con solo `access_token`, HS256 y 15 min, lectura del viewer, firma alterada, payload alterado, `alg: none`, 403 del viewer, 400 del admin con un cuerpo inválido, y Kong (401 generado por Kong y 200 con un token válido; en Render la cabecera original llega como `x-render-origin-server`).

## Resultados

| Prueba | Resultado |
|---|---|
| Unitarias | 91/91 |
| e2e (Postgres real) | 43/43 |
| `verificar-seguridad` local (`.sh` y `.ps1`) | 11/11 PASS |
| `verificar-seguridad` en el CI y contra la nube (Render + Neon) | 11/11 PASS (`docs/evidencia-nube.txt`) |
| Tokens manipulados (API y Kong) | 401 en todas las variantes (`docs/evidencia-tokens.txt`, `docs/evidencia-kong.txt`) |
| Logs de auditoría | 0 secretos en el log (`docs/evidencia-logs.txt`) |
| TLS local | 200 con `-k`, rechazado sin `-k` (`docs/evidencia-tls.txt`) |

Auditoría: [docs/AUDITORIA_PRACTICA_11.md](docs/AUDITORIA_PRACTICA_11.md) (3 hallazgos Medios corregidos). El detalle, el clon limpio, el CI y la nube están en la [bitácora](BITACORA.md).

## Correcciones a la guía (resumen)

1. Para probar una firma alterada se cambia un carácter **del medio**: cambiar solo el relleno del último deja la firma idéntica en bytes, y Kong la acepta.
2. `{vault://env/...}` no funciona en `jwt_secrets.secret` con Kong 3.6. Se usa una plantilla más `entrypoint.sh`.
3. La API compila a CommonJS, no a ESM.
4. `JwtAuthGuard` necesita `PassportModule.register({ defaultStrategy: 'jwt' })` en el módulo que lo usa.
5. El orden de los guards importa: primero `JwtAuthGuard`, luego `RolesGuard`.
6. El login devuelve 200 (`@HttpCode(200)`), no 201.
7. Kong acepta por defecto el token en `?jwt=`; aquí se desactiva.

Detalle en la [bitácora, sección 3](BITACORA.md#3-correcciones-y-precisiones-a-la-guía).

## Antes de la demo

1. Render Free duerme los servicios. Abrir primero `https://ajrm18-p11-productos-api.onrender.com/api/v1/health` y `https://ajrm18-p11-kong.onrender.com/kong-health`, y esperar hasta 1 minuto a que respondan 200.
2. Tener a mano las contraseñas de los usuarios de prueba, sin pegarlas en el chat ni en capturas.
3. Ejecutar `verificar-seguridad.ps1` contra la nube y comprobar el 11/11.
4. Recordar que el token dura 15 minutos: hacer login justo antes de mostrar Swagger.
