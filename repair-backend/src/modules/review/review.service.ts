import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { Prisma } from '@prisma/client';

export class ReviewService {
  /**
   * Submits a review for a completed booking. Only the customer on that
   * specific booking can review it, only once it's COMPLETED, and only once
   * (enforced both by an app-level check for a clean error message and by
   * the DB's unique constraint on bookingId as a hard backstop).
   *
   * Recomputes the worker's WorkerProfile.ratingAvg/ratingCount from the
   * full set of their reviews in the same transaction as the insert, so the
   * aggregate can never drift out of sync with the underlying review rows.
   */
  async submitReview(bookingId: string, customerId: string, rating: number, comment?: string) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw ApiError.notFound('Booking not found');
    if (booking.customerId !== customerId) {
      throw ApiError.forbidden('Only the customer on this booking can leave a review');
    }
    if (booking.status !== 'COMPLETED') {
      throw ApiError.badRequest('You can only review a job after it is marked completed');
    }
    if (!booking.primaryWorkerId) {
      throw ApiError.badRequest('This booking has no assigned worker to review');
    }

    const existing = await prisma.review.findUnique({ where: { bookingId } });
    if (existing) throw ApiError.conflict('You have already reviewed this booking');

    const workerId = booking.primaryWorkerId;

    return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const review = await tx.review.create({
        data: { bookingId, customerId, workerId, rating, comment },
      });

      const agg = await tx.review.aggregate({
        where: { workerId },
        _avg: { rating: true },
        _count: true,
      });

      await tx.workerProfile.updateMany({
        where: { userId: workerId },
        data: {
          ratingAvg: Math.round((agg._avg.rating ?? 0) * 100) / 100,
          ratingCount: agg._count,
        },
      });

      return review;
    });
  }

  async getForBooking(bookingId: string, userId: string, userRole: string) {
    const review = await prisma.review.findUnique({
      where: { bookingId },
      include: { customer: { select: { fullName: true } } },
    });
    if (!review) throw ApiError.notFound('No review found for this booking');

    if (review.customerId !== userId && review.workerId !== userId && userRole !== 'ADMIN') {
      throw ApiError.forbidden('You do not have access to this review');
    }
    return review;
  }

  /** Public — a worker's review history, shown on their profile. */
  async listForWorker(workerId: string) {
    return prisma.review.findMany({
      where: { workerId },
      include: { customer: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async listMyReviewsGiven(customerId: string) {
    return prisma.review.findMany({
      where: { customerId },
      include: { worker: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }
}

export const reviewService = new ReviewService();
