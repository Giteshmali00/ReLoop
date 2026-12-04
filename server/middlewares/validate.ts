import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';

/**
 * Strips MongoDB operator keys (`$`-prefixed or containing `.`) from untrusted JSON bodies
 * before Zod validation to prevent NoSQL operator injection.
 */
export function sanitizeNoSqlKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitizeNoSqlKeys);
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.startsWith('$') || k.includes('.')) continue;
      out[k] = sanitizeNoSqlKeys(v);
    }
    return out;
  }
  return value;
}

export function validateBody<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const cleaned = sanitizeNoSqlKeys(req.body ?? {});
    req.body = schema.parse(cleaned);
    next();
  };
}
