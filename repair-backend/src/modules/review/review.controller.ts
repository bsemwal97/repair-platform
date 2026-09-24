import { Request, Response, NextFunction } from 'express';
import { reviewService } from './review.service';
import { ApiError } from '../../utils/ApiError';

export class ReviewController {
  async submitReview(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { rating, comment } = req.body;
      const review = await reviewService.submitReview(req.params.bookingId, req.user.id, rating, comment);
      res.status(201).json({ success: true, data: review });
    } catch (err) {
      next(err);
    }
  }

  async getForBooking(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const review = await reviewService.getForBooking(req.params.bookingId, req.user.id, req.user.role);
      res.status(200).json({ success: true, data: review });
    } catch (err) {
      next(err);
    }
  }

  async listForWorker(req: Request, res: Response, next: NextFunction) {
    try {
      const reviews = await reviewService.listForWorker(req.params.workerId);
      res.status(200).json({ success: true, data: reviews });
    } catch (err) {
      next(err);
    }
  }

  async listMyReviewsGiven(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const reviews = await reviewService.listMyReviewsGiven(req.user.id);
      res.status(200).json({ success: true, data: reviews });
    } catch (err) {
      next(err);
    }
  }
}

export const reviewController = new ReviewController();
