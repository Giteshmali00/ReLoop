import path from 'node:path';
import mongoose, { type ClientSession } from 'mongoose';
import { env } from './env.ts';
import { logger } from './logger.ts';

interface MemoryReplSetLike {
  getUri(): string;
  stop(): Promise<boolean | void>;
}

let memoryReplSet: MemoryReplSetLike | null = null;
let connectingPromise: Promise<typeof mongoose> | null = null;

export async function connectDatabase(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  if (connectingPromise) {
    return connectingPromise;
  }

  connectingPromise = (async () => {
    let uri = env.mongodbUri;
    if (!uri && env.useInMemoryMongo) {
      const { MongoMemoryReplSet } = await import('mongodb-memory-server');
      const fs = await import('node:fs');
      const localCache = path.resolve(process.cwd(), 'node_modules/.cache/mongodb-memory-server');
      const parentCache = path.resolve(process.cwd(), '../node_modules/.cache/mongodb-memory-server');
      const downloadDir = fs.existsSync(localCache) || !fs.existsSync(parentCache) ? localCache : parentCache;
      const replSet = await MongoMemoryReplSet.create({
        binary: { version: '6.0.19', downloadDir },
        replSet: { count: 1, storageEngine: 'wiredTiger' },
      });
      memoryReplSet = replSet;
      uri = replSet.getUri();
      logger.info('db.memory_replset_started', { mode: env.nodeEnv });
    }

    if (!uri) {
      throw new Error('MONGODB_URI is required when USE_IN_MEMORY_MONGO is disabled.');
    }

    mongoose.set('strictQuery', true);

    await mongoose.connect(uri, {
      maxPoolSize: 20,
      serverSelectionTimeoutMS: 10000,
    });

    logger.info('db.connected', { readyState: mongoose.connection.readyState });
    return mongoose;
  })();

  try {
    return await connectingPromise;
  } finally {
    connectingPromise = null;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryReplSet) {
    await memoryReplSet.stop();
    memoryReplSet = null;
  }
}

export function isDatabaseReady(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function runInTransaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
