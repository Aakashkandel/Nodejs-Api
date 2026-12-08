import { readFileSync } from 'node:fs';
import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';

/** Serves the OpenAPI spec (docs/openapi.yaml) and an interactive Swagger UI. */
export function createDocsRouter() {
  const spec = parse(
    readFileSync(new URL('../../docs/openapi.yaml', import.meta.url), 'utf8'),
  ) as object;
  const router = Router();
  router.get('/openapi.json', (_req, res) => {
    res.json(spec);
  });
  router.use('/', swaggerUi.serve, swaggerUi.setup(spec));
  return router;
}
