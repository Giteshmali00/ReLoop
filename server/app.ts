import express from 'express';
import { errorHandler } from './middlewares/errorHandler.ts';
import { requestContext } from './middlewares/requestContext.ts';
import { createSecurityMiddlewares } from './middlewares/security.ts';
import { createApiRouter } from './routes.ts';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const { helmetMiddleware, corsMiddleware } = createSecurityMiddlewares();
  app.use(helmetMiddleware);
  app.use(corsMiddleware);
  app.use(requestContext);
  app.use(express.json({ limit: '12mb' }));

  app.use('/api/v1', createApiRouter());

  // Centralized error handling for API routes
  app.use('/api/v1', errorHandler);

  return app;
}
