import type { Response } from 'express';
import { storageAdapter } from '../integrations/storage.ts';
import type { AppRequest } from '../middlewares/requestContext.ts';
import { listingService } from '../services/listing.service.ts';
import { verificationService } from '../services/verification.service.ts';
import { AppError } from '../utils/appError.ts';

export const verificationController = {
  async getStatus(req: AppRequest, res: Response) {
    const result = await verificationService.getStatus(req.tenantContext!, req.currentUser!);
    res.json(result);
  },

  async submit(req: AppRequest, res: Response) {
    const result = await verificationService.submit(
      req.tenantContext!,
      req.currentUser!,
      req.body
    );
    res.status(201).json(result);
  },
};

export const listingController = {
  async getCategories(req: AppRequest, res: Response) {
    const result = await listingService.getActiveCategories(req.tenantContext!);
    res.json(result);
  },

  async browse(req: AppRequest, res: Response) {
    const result = await listingService.browse(
      req.tenantContext!,
      req.query as Record<string, unknown>,
      req.currentUser
    );
    res.json(result);
  },

  async getDetail(req: AppRequest, res: Response) {
    const result = await listingService.getDetail(
      req.tenantContext!,
      String(req.params.id),
      req.currentUser
    );
    res.json(result);
  },

  async getPublicProfile(req: AppRequest, res: Response) {
    const result = await listingService.getPublicProfile(
      req.tenantContext!,
      String(req.params.id)
    );
    res.json(result);
  },

  async create(req: AppRequest, res: Response) {
    const result = await listingService.create(
      req.tenantContext!,
      req.currentUser!,
      req.body || {}
    );
    res.status(201).json(result);
  },

  async update(req: AppRequest, res: Response) {
    const result = await listingService.update(
      req.tenantContext!,
      req.currentUser!,
      String(req.params.id),
      req.body || {}
    );
    res.json(result);
  },

  async withdraw(req: AppRequest, res: Response) {
    const result = await listingService.withdraw(
      req.tenantContext!,
      req.currentUser!,
      String(req.params.id),
      req.body?.reason
    );
    res.json(result);
  },

  async servePublicMedia(req: AppRequest, res: Response) {
    const tenantId = String(req.params.tenantId || '');
    const filename = String(req.params.filename || '');
    if (tenantId !== req.tenantContext?.tenantId) {
      throw AppError.notFound('Media not found.');
    }
    const obj = await storageAdapter.getPublicObjectBuffer(tenantId, filename);
    if (!obj) {
      throw AppError.notFound('Media not found.');
    }
    res.setHeader('Content-Type', obj.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(obj.buffer);
  },
};
