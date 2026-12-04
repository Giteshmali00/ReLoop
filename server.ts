import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApp } from './backend/src/app.ts';
import { connectDatabase, disconnectDatabase } from './backend/src/config/database.ts';
import { env } from './backend/src/config/env.ts';
import { logger } from './backend/src/config/logger.ts';
import { seedDemoDatabaseIfEmpty } from './backend/src/config/seed.ts';
import { startOutboxWorker, stopOutboxWorker } from './backend/src/jobs/outboxWorker.ts';

async function startDevOrProdFullstackServer() {
  await connectDatabase();
  await seedDemoDatabaseIfEmpty();
  startOutboxWorker();

  const app = createApp();

  if (!env.isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const server = app.listen(env.port, '0.0.0.0', () => {
    logger.info('server.listening', {
      url: `http://localhost:${env.port}`,
      env: env.nodeEnv,
      tenant: env.defaultTenantId,
    });
  });

  const shutdown = async () => {
    stopOutboxWorker();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

startDevOrProdFullstackServer().catch((err) => {
  logger.error('server.startup_failed', {
    errMessage: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
