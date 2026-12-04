import type { NextFunction, Response } from 'express';
import { env } from '../config/env.ts';
import { TenantModel } from '../models/index.ts';
import { AppError } from '../utils/appError.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';
import type { AppRequest } from './requestContext.ts';

function normalizeHost(rawHost: string | undefined): string {
  if (!rawHost) return '';
  return rawHost.split(':')[0].trim().toLowerCase();
}

export const resolveTenant = asyncHandler(
  async (req: AppRequest, _res: Response, next: NextFunction) => {
    const host = normalizeHost(req.hostname || req.header('host'));
    const requestId = req.requestId || 'unknown';

    let tenant = host
      ? await TenantModel.findOne({ domains: host, active: true }).lean()
      : null;

    if (!tenant && env.allowedTenantHosts.includes(host)) {
      tenant = await TenantModel.findOne({
        tenantId: env.defaultTenantId,
        active: true,
      }).lean();
    }

    // Allow supertest / local test host resolution when in test/dev and host is allowed or 127.0.0.1
    if (!tenant && !env.isProduction && (!host || host === '127.0.0.1' || host === 'localhost')) {
      tenant = await TenantModel.findOne({
        tenantId: env.defaultTenantId,
        active: true,
      }).lean();
    }

    if (!tenant) {
      throw AppError.forbidden('Unknown or inactive campus tenant.', 'UNKNOWN_TENANT');
    }

    req.tenantContext = {
      tenantId: tenant.tenantId,
      collegeName: tenant.collegeName,
      requestId,
      config: {
        handoverWindowMinMinutes: tenant.config?.handoverWindowMinMinutes ?? 15,
        handoverWindowMaxDays: tenant.config?.handoverWindowMaxDays ?? 30,
        maxPhotosPerListing: tenant.config?.maxPhotosPerListing ?? 5,
      },
    };
    next();
  }
);
