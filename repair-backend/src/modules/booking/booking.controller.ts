import { Request, Response, NextFunction } from 'express';
import { bookingService } from './booking.service';
import { ApiError } from '../../utils/ApiError';

export class BookingController {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const booking = await bookingService.create(req.user.id, req.body);
      res.status(201).json({ success: true, data: booking });
    } catch (err) {
      next(err);
    }
  }

  async getOne(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const booking = await bookingService.getByIdForUser(req.params.id, req.user.id, req.user.role);
      res.status(200).json({ success: true, data: booking });
    } catch (err) {
      next(err);
    }
  }

  async listMine(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const bookings = await bookingService.listForCustomer(req.user.id);
      res.status(200).json({ success: true, data: bookings });
    } catch (err) {
      next(err);
    }
  }

  async listAssignedToMe(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const bookings = await bookingService.listForWorker(req.user.id);
      res.status(200).json({ success: true, data: bookings });
    } catch (err) {
      next(err);
    }
  }

  async accept(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const booking = await bookingService.accept(req.params.id, req.user.id);
      res.status(200).json({ success: true, data: booking });
    } catch (err) {
      next(err);
    }
  }

  async assignWorker(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { workerId, role } = req.body;
      const assignment = await bookingService.assignWorker(req.params.id, req.user.id, workerId, role);
      res.status(201).json({ success: true, data: assignment });
    } catch (err) {
      next(err);
    }
  }

  async requestStartOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await bookingService.requestStartOtp(req.params.id);
      res.status(200).json({ success: true, message: 'Start OTP sent to customer', data: result });
    } catch (err) {
      next(err);
    }
  }

  async verifyStartOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const booking = await bookingService.verifyStartOtp(req.params.id, req.body.code);
      res.status(200).json({ success: true, data: booking });
    } catch (err) {
      next(err);
    }
  }

  async requestCompletionOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await bookingService.requestCompletionOtp(req.params.id);
      res.status(200).json({ success: true, message: 'Completion OTP sent to customer', data: result });
    } catch (err) {
      next(err);
    }
  }

  async verifyCompletionOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const { code, finalCost } = req.body;
      const booking = await bookingService.verifyCompletionOtp(req.params.id, code, finalCost);
      res.status(200).json({ success: true, data: booking });
    } catch (err) {
      next(err);
    }
  }

  async cancel(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const booking = await bookingService.cancel(req.params.id, req.user.id, req.body.reason);
      res.status(200).json({ success: true, data: booking });
    } catch (err) {
      next(err);
    }
  }
}

export const bookingController = new BookingController();
