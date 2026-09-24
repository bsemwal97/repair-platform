import { Request, Response, NextFunction } from 'express';
import { kycService } from './kyc.service';
import { ApiError } from '../../utils/ApiError';

export class KycController {
  async submit(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { docType, value, fileUrl } = req.body;
      const doc = await kycService.submit(req.user.id, docType, value, fileUrl);
      res.status(201).json({ success: true, data: doc });
    } catch (err) {
      next(err);
    }
  }

  async listMine(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const docs = await kycService.listForUser(req.user.id);
      res.status(200).json({ success: true, data: docs });
    } catch (err) {
      next(err);
    }
  }

  async reveal(req: Request, res: Response, next: NextFunction) {
    try {
      const doc = await kycService.revealForAdmin(req.params.id);
      res.status(200).json({ success: true, data: doc });
    } catch (err) {
      next(err);
    }
  }

  async review(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { status, rejectionReason } = req.body;
      const doc = await kycService.review(req.params.id, req.user.id, status, rejectionReason);
      res.status(200).json({ success: true, data: doc });
    } catch (err) {
      next(err);
    }
  }
}

export const kycController = new KycController();
