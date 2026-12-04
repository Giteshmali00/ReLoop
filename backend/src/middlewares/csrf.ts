import type { NextFunction, Response } from 'express';
import { AppError } from '../utils/appError.ts';
import { timingSafeEqualStrings } from '../utils/crypto.ts';
import type { AppRequest } from './requestContext.ts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Enforces session-bound CSRF token verification on authenticated state-changing requests.
 */
export function requireCsrf(req: AppRequest, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  // Only enforce when a session cookie authenticated the request
  if (!req.currentSessionSid || !req.currentCsrfToken) {
    next();
    return;
  }

  const headerToken = req.header('x-csrf-token') || '';
  if (!headerToken || !timingSafeEqualStrings(headerToken, req.currentCsrfToken)) {
    throw AppError.forbidden('Invalid or missing CSRF token. Please refresh and try again.', 'CSRF_INVALID');
  }

  next();
}
