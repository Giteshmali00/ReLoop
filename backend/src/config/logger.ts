import { env } from './env.ts';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_RANK: Record<LogLevel | 'silent', number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 99,
};

const REDACTED_KEYS = new Set([
  'password',
  'currentpassword',
  'newpassword',
  'passwordhash',
  'token',
  'csrftoken',
  'sid',
  'cookie',
  'authorization',
  'secret',
  'privateimagedataurl',
  'idimage',
  'phone',
]);

function redactValue(key: string, value: unknown): unknown {
  if (REDACTED_KEYS.has(key.toLowerCase())) {
    return '[REDACTED]';
  }
  if (typeof value === 'string' && value.startsWith('data:image/') && value.length > 120) {
    return `[DATA_URL len=${value.length}]`;
  }
  if (Array.isArray(value)) {
    return value.map((item) => (typeof item === 'object' && item !== null ? redactObject(item as Record<string, unknown>) : item));
  }
  if (typeof value === 'object' && value !== null) {
    return redactObject(value as Record<string, unknown>);
  }
  return value;
}

function redactObject(obj: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    clean[k] = redactValue(k, v);
  }
  return clean;
}

function emit(level: LogLevel, event: string, meta: Record<string, unknown> = {}): void {
  const configured = (env.logLevel as LogLevel | 'silent') || 'info';
  if (LEVEL_RANK[level] < (LEVEL_RANK[configured] ?? 20)) return;

  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...redactObject(meta),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (event: string, meta?: Record<string, unknown>) => emit('debug', event, meta),
  info: (event: string, meta?: Record<string, unknown>) => emit('info', event, meta),
  warn: (event: string, meta?: Record<string, unknown>) => emit('warn', event, meta),
  error: (event: string, meta?: Record<string, unknown>) => emit('error', event, meta),
};
