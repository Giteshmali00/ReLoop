import type { Response } from 'express';
import type { AppRequest } from '../middlewares/requestContext.ts';
import { communityService } from '../services/community.service.ts';
import { handoverService } from '../services/handover.service.ts';
import { requestService } from '../services/request.service.ts';

export const requestController = {
  async create(req: AppRequest, res: Response) {
    const result = await requestService.create(req.tenantContext!, req.currentUser!, req.body);
    res.status(201).json(result);
  },
  async cancel(req: AppRequest, res: Response) {
    const result = await requestService.cancel(
      req.tenantContext!,
      req.currentUser!,
      String(req.params.id)
    );
    res.json(result);
  },
  async accept(req: AppRequest, res: Response) {
    const result = await requestService.accept(
      req.tenantContext!,
      req.currentUser!,
      String(req.params.id)
    );
    res.json(result);
  },
  async decline(req: AppRequest, res: Response) {
    const result = await requestService.decline(
      req.tenantContext!,
      req.currentUser!,
      String(req.params.id),
      req.body?.reason
    );
    res.json(result);
  },
};

export const handoverController = {
  async getById(req: AppRequest, res: Response) {
    const result = await handoverService.getById(
      req.tenantContext!,
      req.currentUser!,
      String(req.params.id)
    );
    res.json(result);
  },
  async proposePlan(req: AppRequest, res: Response) {
    const result = await handoverService.proposePlan(
      req.tenantContext!,
      req.currentUser!,
      String(req.params.id),
      req.body
    );
    res.json(result);
  },
  async confirmPlan(req: AppRequest, res: Response) {
    const result = await handoverService.confirmPlan(
      req.tenantContext!,
      req.currentUser!,
      String(req.params.id)
    );
    res.json(result);
  },
  async confirmCompletion(req: AppRequest, res: Response) {
    const result = await handoverService.confirmCompletion(
      req.tenantContext!,
      req.currentUser!,
      String(req.params.id)
    );
    res.json(result);
  },
  async cancel(req: AppRequest, res: Response) {
    const result = await handoverService.cancel(
      req.tenantContext!,
      req.currentUser!,
      String(req.params.id),
      req.body
    );
    res.json(result);
  },
};

export const communityController = {
  async getFavorites(req: AppRequest, res: Response) {
    res.json(await communityService.getFavorites(req.tenantContext!, req.currentUser!));
  },
  async addFavorite(req: AppRequest, res: Response) {
    res.json(
      await communityService.addFavorite(
        req.tenantContext!,
        req.currentUser!,
        String(req.params.listingId)
      )
    );
  },
  async removeFavorite(req: AppRequest, res: Response) {
    res.json(
      await communityService.removeFavorite(
        req.tenantContext!,
        req.currentUser!,
        String(req.params.listingId)
      )
    );
  },
  async createReport(req: AppRequest, res: Response) {
    res.status(201).json(
      await communityService.createReport(req.tenantContext!, req.currentUser!, req.body)
    );
  },
  async createReview(req: AppRequest, res: Response) {
    res.status(201).json(
      await communityService.createReview(req.tenantContext!, req.currentUser!, req.body)
    );
  },
  async getStudentDashboard(req: AppRequest, res: Response) {
    res.json(await communityService.getStudentDashboard(req.tenantContext!, req.currentUser!));
  },
  async markNotificationRead(req: AppRequest, res: Response) {
    res.json(
      await communityService.markNotificationRead(
        req.tenantContext!,
        req.currentUser!,
        String(req.params.id)
      )
    );
  },
  async markAllNotificationsRead(req: AppRequest, res: Response) {
    res.json(
      await communityService.markAllNotificationsRead(req.tenantContext!, req.currentUser!)
    );
  },
};
