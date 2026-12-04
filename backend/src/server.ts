import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createApp } from './app.ts';
import { connectDatabase, disconnectDatabase } from './config/database.ts';
import { env } from './config/env.ts';
import { logger } from './config/logger.ts';
import { seedDemoDatabaseIfEmpty } from './config/seed.ts';
import { startOutboxWorker, stopOutboxWorker } from './jobs/outboxWorker.ts';

export async function startBackendServer() {
  await connectDatabase();
  await seedDemoDatabaseIfEmpty();
  startOutboxWorker();

  const app = createApp();

  if (env.isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    const parentDistDir = path.resolve(process.cwd(), '../dist');
    const resolvedDist = fs.existsSync(distDir) ? distDir : parentDistDir;
    if (fs.existsSync(resolvedDist)) {
      app.use(express.static(resolvedDist));
      app.get('*', (_req, res) => {
        const indexHtml = path.join(resolvedDist, 'index.html');
        if (fs.existsSync(indexHtml)) {
          res.sendFile(indexHtml);
        } else {
          res.status(404).send('Build output not found.');
        }
      });
    }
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

  return server;
}

const isDirectEntry =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith(path.join('backend', 'src', 'server.ts'));

if (isDirectEntry) {
  startBackendServer().catch((err) => {
    logger.error('server.startup_failed', {
      errMessage: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
  });
}
