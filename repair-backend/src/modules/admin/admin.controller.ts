import { Request, Response, NextFunction } from 'express';
import { adminService } from './admin.service';
import { ApiError } from '../../utils/ApiError';
import { Role, AccountStatus, ProductStatus } from '@prisma/client';

export class AdminController {
  async listUsers(req: Request, res: Response, next: NextFunction) {
    try {
      const role = req.query.role as Role | undefined;
      const status = req.query.status as AccountStatus | undefined;
      const search = req.query.search as string | undefined;
      const users = await adminService.listUsers(role, status, search);
      res.status(200).json({ success: true, data: users });
    } catch (err) {
      next(err);
    }
  }

  async updateUserStatus(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { status, reason } = req.body;
      const user = await adminService.updateUserStatus(req.user.id, req.params.userId, status, reason);
      res.status(200).json({ success: true, data: user });
    } catch (err) {
      next(err);
    }
  }

  async listPendingKyc(req: Request, res: Response, next: NextFunction) {
    try {
      const docs = await adminService.listPendingKyc();
      res.status(200).json({ success: true, data: docs });
    } catch (err) {
      next(err);
    }
  }

  async listAllProducts(req: Request, res: Response, next: NextFunction) {
    try {
      const status = req.query.status as ProductStatus | undefined;
      const search = req.query.search as string | undefined;
      const products = await adminService.listAllProducts(status, search);
      res.status(200).json({ success: true, data: products });
    } catch (err) {
      next(err);
    }
  }

  async moderateProduct(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { status, reason } = req.body;
      const product = await adminService.moderateProduct(req.user.id, req.params.productId, status, reason);
      res.status(200).json({ success: true, data: product });
    } catch (err) {
      next(err);
    }
  }

  async listActiveSosAlerts(req: Request, res: Response, next: NextFunction) {
    try {
      const alerts = await adminService.listActiveSosAlerts();
      res.status(200).json({ success: true, data: alerts });
    } catch (err) {
      next(err);
    }
  }

  async getEarningsReport(req: Request, res: Response, next: NextFunction) {
    try {
      const report = await adminService.getEarningsReport();
      res.status(200).json({ success: true, data: report });
    } catch (err) {
      next(err);
    }
  }

  async getPlatformOverview(req: Request, res: Response, next: NextFunction) {
    try {
      const overview = await adminService.getPlatformOverview();
      res.status(200).json({ success: true, data: overview });
    } catch (err) {
      next(err);
    }
  }

  async getBookingsByCategoryReport(req: Request, res: Response, next: NextFunction) {
    try {
      const report = await adminService.getBookingsByCategoryReport();
      res.status(200).json({ success: true, data: report });
    } catch (err) {
      next(err);
    }
  }

  async getQueueStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const status = await adminService.getQueueStatus();
      res.status(200).json({ success: true, data: status });
    } catch (err) {
      next(err);
    }
  }
}

export const adminController = new AdminController();
