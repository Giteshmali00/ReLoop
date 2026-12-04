import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.ts';
import { logger } from '../config/logger.ts';
import { AppError } from '../utils/appError.ts';

interface MongoLikeError extends Error {
  code?: number;
  keyPattern?: Record<string, unknown>;
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = (req as { requestId?: string }).requestId || 'unknown';

  if (err instanceof AppError) {
    res.status(err.status).json({
      success: false,
      message: err.message,
      code: err.code,
      errors: err.errors,
      error: err.message,
      requestId,
      ...(err.extra || {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    const errors = err.issues.map((issue) => ({
      field: issue.path.join('.') || undefined,
      message: issue.message,
    }));
    const firstMsg = errors[0]?.message || 'Validation failed.';
    res.status(400).json({
      success: false,
      message: firstMsg,
      code: 'VALIDATION_ERROR',
      errors,
      error: firstMsg,
      requestId,
    });
    return;
  }

  // Express JSON body too large
  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: string }).type === 'entity.too.large'
  ) {
    const msg = 'Upload payload exceeds maximum allowed size (12 MB).';
    res.status(413).json({
      success: false,
      message: msg,
      code: 'PAYLOAD_TOO_LARGE',
      errors: [],
      error: msg,
      requestId,
    });
    return;
  }

  // Malformed JSON
  if (err instanceof SyntaxError && 'body' in err) {
    const msg = 'Malformed JSON request body.';
    res.status(400).json({
      success: false,
      message: msg,
      code: 'INVALID_JSON',
      errors: [],
      error: msg,
      requestId,
    });
    return;
  }

  // Mongo duplicate key (e.g., concurrent duplicate insert)
  const mongoErr = err as MongoLikeError;
  if (mongoErr && mongoErr.code === 11000) {
    const msg = 'A conflicting record already exists.';
    res.status(409).json({
      success: false,
      message: msg,
      code: 'CONFLICT',
      errors: [],
      error: msg,
      requestId,
    });
    return;
  }

  logger.error('http.unhandled_error', {
    requestId,
    method: req.method,
    path: req.originalUrl,
    errName: err instanceof Error ? err.name : 'UnknownError',
    errMessage: err instanceof Error ? err.message : String(err),
    ...(env.isProduction ? {} : { stack: err instanceof Error ? err.stack : undefined }),
  });

  const msg = 'An unexpected server error occurred. Please try again.';
  res.status(500).json({
    success: false,
    message: msg,
    code: 'INTERNAL_ERROR',
    errors: [],
    error: msg,
    requestId,
  });
}
