import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app-module.js';
import { registerSwaggerDocumentation } from './http/swagger-documentation.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  if (process.env.NODE_ENV !== 'production') {
    registerSwaggerDocumentation(app);
  }
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();

