import { Request, Response, NextFunction } from 'express';
import { paymentService } from './payment.service';
import { ApiError } from '../../utils/ApiError';

export class PaymentController {
  async initiate(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { type, amount, method } = req.body;
      const result = await paymentService.initiate(req.params.bookingId, req.user.id, type, amount, method);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async confirm(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { gatewayOrderId, gatewayPaymentId } = req.body;
      const payment = await paymentService.confirmAndHold(req.params.id, req.user.id, gatewayOrderId, gatewayPaymentId);
      res.status(200).json({ success: true, data: payment });
    } catch (err) {
      next(err);
    }
  }

  async release(req: Request, res: Response, next: NextFunction) {
    try {
      const payment = await paymentService.release(req.params.id);
      res.status(200).json({ success: true, data: payment });
    } catch (err) {
      next(err);
    }
  }

  async refund(req: Request, res: Response, next: NextFunction) {
    try {
      const payment = await paymentService.refund(req.params.id);
      res.status(200).json({ success: true, data: payment });
    } catch (err) {
      next(err);
    }
  }

  async listForBooking(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const payments = await paymentService.listForBooking(req.params.bookingId, req.user.id, req.user.role);
      res.status(200).json({ success: true, data: payments });
    } catch (err) {
      next(err);
    }
  }
}

export const paymentController = new PaymentController();
