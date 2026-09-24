import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { generateSixDigitCode, hashCode, compareCode } from '../../utils/otpCode';
import { smsProvider } from '../../utils/notificationProviders';
import { paymentService } from '../payment/payment.service';
import { notificationService } from '../notification/notification.service';
import { workerService } from '../worker/worker.service';
import { scheduleBookingMatchRetry } from '../../queues/bookingMatch.queue';
import { logger } from '../../utils/logger';
import { BookingType, PricingType, WorkerRoleInBooking } from '@prisma/client';

const JOB_OTP_TTL_MINUTES = 15;

interface CreateBookingInput {
  category: string;
  type: BookingType;
  pricingType: PricingType;
  materialIncluded: boolean;
  addressText: string;
  latitude?: number;
  longitude?: number;
  scheduledAt?: string;
  estimatedCost: number;
  preferredWorkerId?: string;
}

export class BookingService {
  async create(customerId: string, input: CreateBookingInput) {
    if (input.preferredWorkerId) {
      const worker = await prisma.workerProfile.findUnique({
        where: { userId: input.preferredWorkerId },
      });
      if (!worker) throw ApiError.notFound('Preferred worker not found');
      if (!worker.isAvailable || worker.kycStatus !== 'VERIFIED') {
        throw ApiError.badRequest('Preferred worker is not currently available or not KYC-verified');
      }
    }

    const booking = await prisma.booking.create({
      data: {
        customerId,
        primaryWorkerId: input.preferredWorkerId,
        category: input.category,
        type: input.type,
        pricingType: input.pricingType,
        materialIncluded: input.materialIncluded,
        addressText: input.addressText,
        latitude: input.latitude,
        longitude: input.longitude,
        scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
        estimatedCost: input.estimatedCost,
        status: 'PENDING',
      },
    });

    // Auto-matching: for instant bookings with no preferred worker and a
    // known job location, notify the nearest available/verified candidates
    // so they can race to accept via the existing accept() endpoint. This
    // deliberately doesn't force-assign a worker — accept() already handles
    // the PENDING-status race condition correctly, so reusing it here avoids
    // a second, parallel assignment path.
    if (input.type === 'INSTANT' && !input.preferredWorkerId && input.latitude != null && input.longitude != null) {
      try {
        const candidates = await workerService.matchNearbyWorkers(input.category, input.latitude, input.longitude);
        await Promise.all(
          candidates.map((c: { userId: string }) =>
            notificationService.notify(
              c.userId,
              'BOOKING',
              'New job nearby',
              `A new ${input.category} job is available near you. First to accept gets it.`,
              { bookingId: booking.id }
            )
          )
        );
        // If nobody accepts within a few minutes, re-check and re-notify the
        // (freshly re-queried) candidate pool — see queues/bookingMatch.worker.ts.
        await scheduleBookingMatchRetry(booking.id, 1);
      } catch (err) {
        // Matching is a best-effort convenience — a failure here must never
        // block booking creation itself.
        logger.error('Worker auto-matching failed', {
          bookingId: booking.id,
          error: err instanceof Error ? err.message : err,
        });
      }
    }

    return booking;
  }

  async getById(id: string) {
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { workers: true, payments: true },
    });
    if (!booking) throw ApiError.notFound('Booking not found');
    return booking;
  }

  /** Access-controlled read for the public GET /:id endpoint — participants or admin only. */
  async getByIdForUser(id: string, userId: string, userRole: string) {
    const booking = await this.getById(id);
    const isParticipant =
      booking.customerId === userId ||
      booking.primaryWorkerId === userId ||
      booking.workers.some((w: { workerId: string }) => w.workerId === userId);

    if (!isParticipant && userRole !== 'ADMIN') {
      throw ApiError.forbidden('You do not have access to this booking');
    }
    return booking;
  }

  async listForCustomer(customerId: string) {
    return prisma.booking.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      include: { workers: true, payments: true },
    });
  }

  async listForWorker(workerId: string) {
    return prisma.booking.findMany({
      where: { OR: [{ primaryWorkerId: workerId }, { workers: { some: { workerId } } }] },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Worker accepts a booking they were matched to or requested for. */
  async accept(bookingId: string, workerId: string) {
    const booking = await this.getById(bookingId);
    if (booking.status !== 'PENDING') {
      throw ApiError.badRequest(`Booking is already ${booking.status.toLowerCase()}`);
    }

    const updated = await prisma.booking.update({
      where: { id: bookingId },
      data: { primaryWorkerId: workerId, status: 'ACCEPTED' },
    });

    await notificationService.notify(
      booking.customerId,
      'BOOKING',
      'Booking accepted',
      `A worker has accepted your ${booking.category} booking.`,
      { bookingId }
    );

    return updated;
  }

  /** Contractor/lead worker adds team members to a multi-worker job. */
  async assignWorker(
    bookingId: string,
    requesterId: string,
    workerId: string,
    role: WorkerRoleInBooking
  ) {
    const booking = await this.getById(bookingId);
    if (booking.primaryWorkerId !== requesterId) {
      throw ApiError.forbidden('Only the lead worker on this booking can assign team members');
    }

    return prisma.bookingWorker.create({
      data: { bookingId, workerId, role },
    });
  }

  /** Generates and SMS's a start-job OTP to the customer; worker must enter it on-site. */
  async requestStartOtp(bookingId: string) {
    const booking = await this.getById(bookingId);
    if (booking.status !== 'ACCEPTED') {
      throw ApiError.badRequest('Booking must be ACCEPTED before starting the job');
    }

    const customer = await prisma.user.findUnique({ where: { id: booking.customerId } });
    if (!customer) throw ApiError.notFound('Customer not found');

    const code = generateSixDigitCode();
    const startOtpHash = await hashCode(code);
    const startOtpExpiresAt = new Date(Date.now() + JOB_OTP_TTL_MINUTES * 60 * 1000);

    await prisma.booking.update({ where: { id: bookingId }, data: { startOtpHash, startOtpExpiresAt } });
    await smsProvider.send(
      customer.phone,
      `Share this code with your Repair worker to start the job: ${code}. Valid ${JOB_OTP_TTL_MINUTES} min.`
    );

    return { sentTo: customer.phone, expiresAt: startOtpExpiresAt };
  }

  /** Worker enters the code the customer gave them; job flips to IN_PROGRESS. */
  async verifyStartOtp(bookingId: string, code: string) {
    const booking = await this.getById(bookingId);
    if (!booking.startOtpHash || !booking.startOtpExpiresAt) {
      throw ApiError.badRequest('No start OTP was requested for this booking');
    }
    if (booking.startOtpExpiresAt < new Date()) {
      throw ApiError.badRequest('Start OTP has expired — request a new one');
    }
    const valid = await compareCode(code, booking.startOtpHash);
    if (!valid) throw ApiError.badRequest('Incorrect start OTP');

    const updated = await prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'IN_PROGRESS', startedAt: new Date(), startOtpHash: null, startOtpExpiresAt: null },
    });

    await notificationService.notify(
      booking.customerId,
      'JOB_STARTED',
      'Job started',
      `Work has started on your ${booking.category} booking.`,
      { bookingId }
    );

    return updated;
  }

  /** Generates and SMS's a completion OTP to the customer; worker enters it to close the job. */
  async requestCompletionOtp(bookingId: string) {
    const booking = await this.getById(bookingId);
    if (booking.status !== 'IN_PROGRESS') {
      throw ApiError.badRequest('Booking must be IN_PROGRESS before completing the job');
    }

    const customer = await prisma.user.findUnique({ where: { id: booking.customerId } });
    if (!customer) throw ApiError.notFound('Customer not found');

    const code = generateSixDigitCode();
    const completionOtpHash = await hashCode(code);
    const completionOtpExpiresAt = new Date(Date.now() + JOB_OTP_TTL_MINUTES * 60 * 1000);

    await prisma.booking.update({
      where: { id: bookingId },
      data: { completionOtpHash, completionOtpExpiresAt },
    });
    await smsProvider.send(
      customer.phone,
      `Share this code with your Repair worker once the job is done: ${code}. Valid ${JOB_OTP_TTL_MINUTES} min.`
    );

    return { sentTo: customer.phone, expiresAt: completionOtpExpiresAt };
  }

  async verifyCompletionOtp(bookingId: string, code: string, finalCost?: number) {
    const booking = await this.getById(bookingId);
    if (!booking.completionOtpHash || !booking.completionOtpExpiresAt) {
      throw ApiError.badRequest('No completion OTP was requested for this booking');
    }
    if (booking.completionOtpExpiresAt < new Date()) {
      throw ApiError.badRequest('Completion OTP has expired — request a new one');
    }
    const valid = await compareCode(code, booking.completionOtpHash);
    if (!valid) throw ApiError.badRequest('Incorrect completion OTP');

    const updated = await prisma.booking.update({
      where: { id: bookingId },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
        finalCost: finalCost ?? booking.estimatedCost,
        completionOtpHash: null,
        completionOtpExpiresAt: null,
      },
    });

    await notificationService.notify(
      booking.customerId,
      'JOB_FINISHED',
      'Job completed',
      `Your ${booking.category} booking is complete. Final cost: ₹${updated.finalCost}.`,
      { bookingId }
    );
    await notificationService.notify(
      booking.customerId,
      'REVIEW_REMINDER',
      'Rate your experience',
      `How was your ${booking.category} service? Leave a review to help other customers.`,
      { bookingId }
    );

    return updated;
  }

  async cancel(bookingId: string, actorId: string, reason: string) {
    const booking = await this.getById(bookingId);
    if (booking.status === 'COMPLETED' || booking.status === 'CANCELLED') {
      throw ApiError.badRequest(`Cannot cancel a booking that is already ${booking.status.toLowerCase()}`);
    }
    if (booking.customerId !== actorId && booking.primaryWorkerId !== actorId) {
      throw ApiError.forbidden('Only the customer or assigned worker can cancel this booking');
    }

    const updated = await prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason },
    });

    // Auto-refund any escrow-held or still-pending payments — previously these
    // were left stranded in HELD/PENDING state with no automatic refund path.
    const refundablePayments = await prisma.payment.findMany({
      where: { bookingId, status: { in: ['HELD', 'PENDING'] } },
    });
    for (const payment of refundablePayments) {
      try {
        await paymentService.refund(payment.id);
      } catch (err) {
        logger.error('Auto-refund failed on booking cancellation', {
          bookingId,
          paymentId: payment.id,
          error: err instanceof Error ? err.message : err,
        });
      }
    }

    return updated;
  }
}

export const bookingService = new BookingService();
