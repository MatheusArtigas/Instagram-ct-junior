import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app-module.js';
import { registerSwaggerDocumentation } from './http/swagger-documentation.js';
import { ImageCleanupWorker } from './storage/image-cleanup-worker.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    cors: true,
  });
  app.enableShutdownHooks();
  if (
    process.env.NODE_ENV !== 'production' ||
    process.env.SWAGGER_ENABLED === 'true'
  ) {
    registerSwaggerDocumentation(app);
  }
  await app.listen(process.env.PORT ?? 3000);
  app.get(ImageCleanupWorker).start();
}
await bootstrap();

