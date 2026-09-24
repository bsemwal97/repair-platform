import { Request, Response, NextFunction } from 'express';
import { trackingService } from './tracking.service';
import { ApiError } from '../../utils/ApiError';

export class TrackingController {
  async giveConsent(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const session = await trackingService.giveConsent(
        req.params.bookingId,
        req.user.id,
        req.body.estimatedDurationMin
      );
      res.status(200).json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  }

  async recordArrival(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const session = await trackingService.recordArrival(req.params.bookingId, req.user.id);
      res.status(200).json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  }

  async ping(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { latitude, longitude, accuracyM } = req.body;
      const ping = await trackingService.ping(req.params.bookingId, req.user.id, latitude, longitude, accuracyM);
      res.status(201).json({ success: true, data: ping });
    } catch (err) {
      next(err);
    }
  }

  async startBreak(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const session = await trackingService.startBreak(req.params.bookingId, req.user.id);
      res.status(200).json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  }

  async endBreak(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const session = await trackingService.endBreak(req.params.bookingId, req.user.id);
      res.status(200).json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  }

  async recordFinish(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const session = await trackingService.recordFinish(req.params.bookingId, req.user.id);
      res.status(200).json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  }

  async getRouteHistory(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const pings = await trackingService.getRouteHistory(req.params.bookingId, req.user.id);
      res.status(200).json({ success: true, data: pings });
    } catch (err) {
      next(err);
    }
  }

  async getLiveStatus(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const status = await trackingService.getLiveStatus(req.params.bookingId, req.user.id);
      res.status(200).json({ success: true, data: status });
    } catch (err) {
      next(err);
    }
  }
}

export const trackingController = new TrackingController();
