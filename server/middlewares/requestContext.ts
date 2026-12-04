import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { logger } from '../config/logger.ts';
import type { TenantContext, User } from '../types.ts';

export interface AppRequest extends Request {
  requestId?: string;
  tenantContext?: TenantContext;
  currentUser?: User;
  currentSessionSid?: string;
  currentCsrfToken?: string;
}

export function requestContext(req: AppRequest, res: Response, next: NextFunction): void {
  const incomingId = req.header('x-request-id');
  const requestId =
    incomingId && /^[a-zA-Z0-9_-]{8,64}$/.test(incomingId)
      ? incomingId
      : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = Date.now();
  res.on('finish', () => {
    if (!req.originalUrl.startsWith('/api/')) return;
    logger.info('http.request', {
      requestId,
      tenantId: req.tenantContext?.tenantId,
      actorId: req.currentUser?.id,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      statusCode: res.statusCode,
      durationMs: Date.now() - startedAt,
    });
  });

  next();
}
