# nestjs-productos-api (Práctica 11)

API de Productos (NestJS 12 + TypeORM + PostgreSQL) de la Semana 7, copiada desde `ajrm18/apisemana2`
y protegida en la Semana 11 con JWT (HS256, 15 min) y roles `admin` / `viewer`.

La documentación completa (variables de entorno, usuarios, cómo usar el token en Swagger, Kong,
resultados y correcciones a la guía) está en el [README de la raíz](../README.md) y en la
[bitácora](../BITACORA.md). La historia anterior a la Semana 11 sigue en el repositorio `apisemana2`.

```powershell
cd nestjs-productos-api
copy .env.example .env      # y cambiar todos los valores CAMBIAME
npm ci
npm run build
npm run start:prod          # http://localhost:3011/api/docs (PORT=3011 del .env, el que usa Kong local)
npm test -- --runInBand     # unitarias
npm run test:e2e -- --runInBand --detectOpenHandles --forceExit   # e2e (necesita DATABASE_URL)
```
