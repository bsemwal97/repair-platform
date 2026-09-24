import { Request, Response, NextFunction } from 'express';
import { safetyService } from './safety.service';
import { ApiError } from '../../utils/ApiError';

export class SafetyController {
  async triggerSos(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { latitude, longitude, reason } = req.body;
      const triggeredBy = req.user.role === 'CUSTOMER' ? 'CUSTOMER' : 'WORKER';
      const alert = await safetyService.triggerSos(
        req.params.bookingId,
        req.user.id,
        triggeredBy,
        latitude,
        longitude,
        reason
      );
      res.status(201).json({ success: true, data: alert });
    } catch (err) {
      next(err);
    }
  }

  async acknowledge(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const alert = await safetyService.acknowledge(req.params.id, req.user.id);
      res.status(200).json({ success: true, data: alert });
    } catch (err) {
      next(err);
    }
  }

  async resolve(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const alert = await safetyService.resolve(req.params.id, req.user.id, req.body.status);
      res.status(200).json({ success: true, data: alert });
    } catch (err) {
      next(err);
    }
  }

  async listForBooking(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const alerts = await safetyService.listForBooking(req.params.bookingId, req.user.id);
      res.status(200).json({ success: true, data: alerts });
    } catch (err) {
      next(err);
    }
  }

  async checkIn(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const result = await safetyService.checkIn(req.params.bookingId, req.user.id, req.body.ok);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async runSafetyCheck(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await safetyService.runSafetyCheck(req.params.bookingId);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async addTrustedContact(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { name, phone, relation } = req.body;
      const contact = await safetyService.addTrustedContact(req.user.id, name, phone, relation);
      res.status(201).json({ success: true, data: contact });
    } catch (err) {
      next(err);
    }
  }

  async listTrustedContacts(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const contacts = await safetyService.listTrustedContacts(req.user.id);
      res.status(200).json({ success: true, data: contacts });
    } catch (err) {
      next(err);
    }
  }

  async removeTrustedContact(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      await safetyService.removeTrustedContact(req.user.id, req.params.id);
      res.status(200).json({ success: true, message: 'Trusted contact removed' });
    } catch (err) {
      next(err);
    }
  }
}

export const safetyController = new SafetyController();
