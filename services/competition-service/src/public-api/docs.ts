import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { RATE_LIMIT } from './api-key.guard.js';

/** OpenAPI of the public API only: <prefix>/public/docs (page) and <prefix>/public/docs-json */
export function setupPublicDocs(app: INestApplication, prefix: string): void {
  const config = new DocumentBuilder()
    .setTitle('ft_transcendence public API')
    .setDescription(
      [
        'Read tournaments, teams and standings, and manage draft tournaments from your own program.',
        'Ask a platform admin for an API key and send it in the `X-API-Key` header of every request.',
        `Each key can make ${RATE_LIMIT} requests per minute: see the \`X-RateLimit-Remaining\` header.`,
      ].join('\n\n'),
    )
    .setVersion('1.0')
    .addApiKey({ type: 'apiKey', name: 'X-API-Key', in: 'header' }, 'api-key')
    .build();
  const full = SwaggerModule.createDocument(app, config);
  const root = `${prefix}/public/`;
  const paths = Object.fromEntries(Object.entries(full.paths).filter(([p]) => p.startsWith(root)));
  const document = { ...full, paths, components: { ...full.components, schemas: usedSchemas(paths, full.components?.schemas ?? {}) } };
  SwaggerModule.setup(`${root}docs`, app, document, {
    jsonDocumentUrl: `${root}docs-json`,
    customSiteTitle: 'ft_transcendence public API',
  });
}

/** only the schemas the public routes refer to, directly or through another schema */
function usedSchemas<T>(paths: unknown, schemas: Record<string, T>): Record<string, T> {
  const used: Record<string, T> = {};
  const visit = (node: unknown) => {
    for (const [, name] of JSON.stringify(node).matchAll(/"#\/components\/schemas\/([^"]+)"/g)) {
      if (name in used || !(name in schemas)) continue;
      used[name] = schemas[name];
      visit(schemas[name]);
    }
  };
  visit(paths);
  return used;
}
