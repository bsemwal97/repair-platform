import { Request, Response, NextFunction } from 'express';
import { workerService } from './worker.service';
import { ApiError } from '../../utils/ApiError';

export class WorkerController {
  async getMyProfile(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const profile = await workerService.getByUserId(req.user.id);
      res.status(200).json({ success: true, data: profile });
    } catch (err) {
      next(err);
    }
  }

  async updateMyProfile(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const updated = await workerService.update(req.user.id, req.body);
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }

  async addPortfolioItem(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { type, url } = req.body;
      const updated = await workerService.addPortfolioItem(req.user.id, type, url);
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }

  async removePortfolioItem(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { type, url } = req.body;
      const updated = await workerService.removePortfolioItem(req.user.id, type, url);
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }

  async searchAvailable(req: Request, res: Response, next: NextFunction) {
    try {
      const category = req.query.category as string | undefined;
      const workers = await workerService.searchAvailable(category);
      res.status(200).json({ success: true, data: workers });
    } catch (err) {
      next(err);
    }
  }
}

export const workerController = new WorkerController();
