import type { Response } from 'express';
import type { AppRequest } from '../middlewares/requestContext.ts';
import { adminService } from '../services/admin.service.ts';

export const adminController = {
  async getOverview(req: AppRequest, res: Response) {
    res.json(await adminService.getOverview(req.tenantContext!));
  },
  async getVerifications(req: AppRequest, res: Response) {
    res.json(await adminService.getPendingVerifications(req.tenantContext!));
  },
  async getVerificationImage(req: AppRequest, res: Response) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.json(await adminService.getVerificationImage(req.tenantContext!, String(req.params.id)));
  },
  async decideVerification(req: AppRequest, res: Response) {
    res.json(
      await adminService.decideVerification(
        req.tenantContext!,
        req.currentUser!,
        String(req.params.id),
        req.body
      )
    );
  },
  async getListings(req: AppRequest, res: Response) {
    const status = typeof req.query.status === 'string' ? req.query.status : 'pending_approval';
    res.json(await adminService.getListings(req.tenantContext!, status));
  },
  async moderateListing(req: AppRequest, res: Response) {
    res.json(
      await adminService.moderateListing(
        req.tenantContext!,
        req.currentUser!,
        String(req.params.id),
        req.body
      )
    );
  },
  async getStudents(req: AppRequest, res: Response) {
    res.json(
      await adminService.getStudents(req.tenantContext!, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        verificationStatus:
          typeof req.query.verificationStatus === 'string'
            ? req.query.verificationStatus
            : undefined,
        accountStatus:
          typeof req.query.accountStatus === 'string' ? req.query.accountStatus : undefined,
      })
    );
  },
  async updateStudentStatus(req: AppRequest, res: Response) {
    res.json(
      await adminService.updateStudentStatus(
        req.tenantContext!,
        req.currentUser!,
        String(req.params.id),
        req.body
      )
    );
  },
  async getHandovers(req: AppRequest, res: Response) {
    res.json(await adminService.getHandovers(req.tenantContext!));
  },
  async forceHandoverAction(req: AppRequest, res: Response) {
    res.json(
      await adminService.forceHandoverAction(
        req.tenantContext!,
        req.currentUser!,
        String(req.params.id),
        req.body
      )
    );
  },
  async getReports(req: AppRequest, res: Response) {
    res.json(await adminService.getReports(req.tenantContext!));
  },
  async resolveReport(req: AppRequest, res: Response) {
    res.json(
      await adminService.resolveReport(
        req.tenantContext!,
        req.currentUser!,
        String(req.params.id),
        req.body
      )
    );
  },
  async getReviews(req: AppRequest, res: Response) {
    res.json(await adminService.getReviews(req.tenantContext!));
  },
  async setReviewVisibility(req: AppRequest, res: Response) {
    res.json(
      await adminService.setReviewVisibility(
        req.tenantContext!,
        req.currentUser!,
        String(req.params.id),
        req.body
      )
    );
  },
  async getCategories(req: AppRequest, res: Response) {
    res.json(await adminService.getCategories(req.tenantContext!));
  },
  async createCategory(req: AppRequest, res: Response) {
    res.status(201).json(
      await adminService.createCategory(req.tenantContext!, req.currentUser!, req.body.name)
    );
  },
  async updateCategory(req: AppRequest, res: Response) {
    res.json(
      await adminService.updateCategory(
        req.tenantContext!,
        req.currentUser!,
        String(req.params.id),
        req.body
      )
    );
  },
};
