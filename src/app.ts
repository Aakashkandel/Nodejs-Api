import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env, isProduction } from './config/env.js';
import { logger } from './config/logger.js';
import { createDocsRouter } from './docs/swagger.js';
import { sendSuccess } from './utils/http.js';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { createApiRateLimiter } from './middlewares/rate-limit.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createProductRouter } from './modules/products/product.routes.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  // "simple" parser never builds nested objects from the query string (blocks `?a[$ne]=x`).
  app.set('query parser', 'simple');

  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/health' } }));
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      credentials: true,
      methods: ['GET', 'POST'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );
  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());

  app.get('/health', (_req, res) => {
    sendSuccess(res, 200, { status: 'ok' });
  });

  // API docs are for development; enable deliberately (e.g. behind auth) if needed in production.
  if (!isProduction) app.use('/docs', createDocsRouter());

  const api = Router();
  api.use(createApiRateLimiter());
  api.use('/auth', createAuthRouter());
  api.use('/products', createProductRouter());
  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
