import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

function parseList(raw: string | undefined, fallback: string[]): string[] {
  if (!raw || !raw.trim()) return fallback;
  return raw
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

const sessionSecret = process.env.SESSION_SECRET || (isProduction ? '' : 'dev-reloop-session-secret-change-me-32ch');
if (isProduction && sessionSecret.length < 32) {
  throw new Error('SESSION_SECRET must be configured (min 32 characters) in production.');
}

const mongodbUri = process.env.MONGODB_URI?.trim() || '';
if (isProduction && !mongodbUri) {
  throw new Error('MONGODB_URI must be configured in production.');
}

export const env = {
  nodeEnv,
  isProduction,
  isTest,
  port: Number(process.env.PORT || 3000),
  logLevel: process.env.LOG_LEVEL || (isTest ? 'silent' : 'info'),
  mongodbUri,
  useInMemoryMongo:
    !mongodbUri && !isProduction && process.env.USE_IN_MEMORY_MONGO !== 'false',
  defaultTenantId: process.env.DEFAULT_TENANT_ID?.trim() || 'met-iom',
  defaultCollegeName: process.env.DEFAULT_COLLEGE_NAME?.trim() || 'MET Institute of Management',
  allowedTenantHosts: parseList(process.env.ALLOWED_TENANT_HOSTS, ['localhost', '127.0.0.1']),
  corsOrigins: parseList(
    process.env.CORS_ORIGINS,
    ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:5173', 'http://127.0.0.1:5173']
  ),
  sessionSecret,
  sessionTtlMs: Math.max(1, Number(process.env.SESSION_TTL_HOURS || 12)) * 60 * 60 * 1000,
  storageRoot: process.env.STORAGE_ROOT?.trim() || './storage',
  enableDemoAuth: !isProduction && process.env.ENABLE_DEMO_AUTH !== 'false',
  seedDemoData: !isProduction && process.env.SEED_DEMO_DATA !== 'false',
} as const;
