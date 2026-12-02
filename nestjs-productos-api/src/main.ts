import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configurarApp } from './configurar-app';
import { opcionesHttps, PUERTO_HTTPS_POR_DEFECTO } from './https-options';

const SWAGGER_CSS_ACCESIBLE = [
  '.swagger-ui .opblock.opblock-get .opblock-summary-method{background:#0b5cad}',
  '.swagger-ui .opblock.opblock-post .opblock-summary-method{background:#1a6b32}',
  '.swagger-ui .opblock.opblock-put .opblock-summary-method{background:#8a4b00}',
  '.swagger-ui .opblock.opblock-patch .opblock-summary-method{background:#1f6b5c}',
  '.swagger-ui .opblock.opblock-delete .opblock-summary-method{background:#a3201a}',
  '.swagger-ui .info .title small.version-stamp{background:#3d6b00}',
  '.swagger-ui .info .title small{background:#4f5562}',
  '.swagger-ui .opblock-summary-path a,.swagger-ui .opblock-summary-path .nostyle{display:inline-block;min-height:24px;line-height:24px}',
  '.swagger-ui .opblock-summary-control,.swagger-ui .opblock-control-arrow,.swagger-ui .authorization__btn{min-height:24px;min-width:24px}',
].join('');

async function bootstrap() {
  // Paso 8 (opcional): HTTPS local con certificado autofirmado si HTTPS_ENABLED=true y existen los archivos.
  const { opciones: httpsOptions, aviso } = opcionesHttps();
  const app = await NestFactory.create(AppModule, httpsOptions ? { httpsOptions } : {});
  if (aviso) new Logger('Bootstrap').warn(aviso);

  configurarApp(app);

  const config = new DocumentBuilder()
    .setTitle('API de Productos')
    .setDescription(
      'CRUD de productos con PostgreSQL, protegido con JWT (HS256, 15 min) y roles admin/viewer. POST validado con JSON Schema (ajv). Semana 11, Integracion de Sistemas',
    )
    .setVersion('1.0')
    // Semana 11: botón Authorize de Swagger (pegar solo el access_token, sin la palabra Bearer).
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    // P1-03: contraste 4.5:1 en las etiquetas de los metodos y la version, y objetivos de 24 px (WCAG 2.2 AA).
    customCss: SWAGGER_CSS_ACCESIBLE,
    customSiteTitle: 'API de Productos - Swagger',
  });

  const puerto = httpsOptions
    ? (process.env.HTTPS_PORT ?? PUERTO_HTTPS_POR_DEFECTO)
    : (process.env.PORT ?? 3000);
  await app.listen(puerto);
  new Logger('Bootstrap').log(`API escuchando en ${httpsOptions ? 'https' : 'http'}://localhost:${puerto}`);
}

bootstrap().catch((error: unknown) => {
  const motivo = error instanceof Error ? error.message : String(error);
  new Logger('Bootstrap').error(`No se pudo arrancar la API: ${motivo}`);
  process.exit(1);
});
