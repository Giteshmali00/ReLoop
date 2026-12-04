import type { Response } from 'express';
import { clearSessionCookies, setSessionCookies } from '../middlewares/auth.ts';
import type { AppRequest } from '../middlewares/requestContext.ts';
import { authService } from '../services/auth.service.ts';

export const authController = {
  async getMe(req: AppRequest, res: Response) {
    const result = await authService.getMe(
      req.tenantContext!,
      req.currentUser,
      req.currentCsrfToken
    );
    res.json(result);
  },

  async login(req: AppRequest, res: Response) {
    const result = await authService.login(
      req.tenantContext!,
      req.ip || 'unknown',
      req.body,
      req.currentSessionSid
    );
    setSessionCookies(res, result.sid, result.csrfToken);
    res.json({ user: result.user, next: result.next, csrfToken: result.csrfToken });
  },

  async demoLogin(req: AppRequest, res: Response) {
    const result = await authService.demoLogin(
      req.tenantContext!,
      req.body.userId,
      req.currentSessionSid
    );
    setSessionCookies(res, result.sid, result.csrfToken);
    res.json({ user: result.user, csrfToken: result.csrfToken });
  },

  async register(req: AppRequest, res: Response) {
    const result = await authService.register(req.tenantContext!, req.body);
    setSessionCookies(res, result.sid, result.csrfToken);
    res.status(201).json({ user: result.user, csrfToken: result.csrfToken });
  },

  async logout(req: AppRequest, res: Response) {
    const result = await authService.logout(req.tenantContext!, req.currentSessionSid);
    clearSessionCookies(res);
    res.json(result);
  },

  async updateProfile(req: AppRequest, res: Response) {
    const result = await authService.updateProfile(
      req.tenantContext!,
      req.currentUser!,
      req.body
    );
    res.json(result);
  },

  async changePassword(req: AppRequest, res: Response) {
    const result = await authService.changePassword(
      req.tenantContext!,
      req.currentUser!,
      req.currentSessionSid,
      req.body
    );
    if ('sid' in result && result.sid && result.csrfToken) {
      setSessionCookies(res, result.sid, result.csrfToken);
    }
    res.json({ ok: true });
  },
};
