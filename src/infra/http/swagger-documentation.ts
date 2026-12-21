import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Express, Response } from 'express';
import { openApiDocument } from './openapi-document.js';

const swaggerPage = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Instagram CT Junior API</title>
    <link rel="stylesheet" href="/docs/swagger-ui.css">
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/docs/swagger-ui-bundle.js"></script>
    <script>
      SwaggerUIBundle({
        url: '/docs/openapi.json',
        dom_id: '#swagger-ui',
        validatorUrl: null,
      });
    </script>
  </body>
</html>`;

export function registerSwaggerDocumentation(
  app: NestExpressApplication,
): void {
  const server: Express = app.getHttpAdapter().getInstance();
  const require = createRequire(import.meta.url);
  let assetDirectory: string;
  try {
    assetDirectory = dirname(require.resolve('swagger-ui-dist/package.json'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'MODULE_NOT_FOUND') return;
    throw error;
  }

  server.get('/docs/openapi.json', (_request, response: Response) => {
    response.json(openApiDocument);
  });
  server.get('/docs', (_request, response: Response) => {
    response.type('html').send(swaggerPage);
  });
  for (const filename of ['swagger-ui.css', 'swagger-ui-bundle.js']) {
    server.get(`/docs/${filename}`, (_request, response: Response) => {
      response.sendFile(join(assetDirectory, filename));
    });
  }
}
