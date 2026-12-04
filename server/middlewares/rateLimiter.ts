import rateLimit from 'express-rate-limit';
import { env } from '../config/env.ts';

export const authRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: env.isTest ? 500 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    const msg = 'Too many authentication requests. Please wait a few minutes and try again.';
    res.status(429).json({
      success: false,
      message: msg,
      code: 'RATE_LIMITED',
      errors: [],
      error: msg,
      requestId: (req as { requestId?: string }).requestId,
    });
  },
});

export const writeRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.isTest ? 500 : 80,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    const msg = 'Too many requests in a short window. Please slow down and retry.';
    res.status(429).json({
      success: false,
      message: msg,
      code: 'RATE_LIMITED',
      errors: [],
      error: msg,
      requestId: (req as { requestId?: string }).requestId,
    });
  },
});
