import { Worker, Job } from 'bullmq';
import { redisConnection } from '../config/redis';
import { prisma } from '../config/database';
import { env } from '../config/env';
import { workerService } from '../modules/worker/worker.service';
import { notificationService } from '../modules/notification/notification.service';
import { logger } from '../utils/logger';
import { BOOKING_MATCH_QUEUE, scheduleBookingMatchRetry, BookingMatchRetryPayload } from './bookingMatch.queue';

/**
 * Re-checks an instant booking that had no accepted worker at creation time.
 * If it's still PENDING, re-runs the same nearby-worker match and re-notifies
 * the current candidate pool (workers who've since gone unavailable drop out
 * naturally since matching re-queries fresh availability/KYC status each
 * time — no need to track who was already notified). Schedules a further
 * retry up to BOOKING_MATCH_MAX_ATTEMPTS, then gives up silently; the
 * booking remains visible to any worker browsing/searching regardless.
 */
export async function processBookingMatchRetry(job: Job<BookingMatchRetryPayload>): Promise<{ renotified: number } | { skipped: string }> {
  const { bookingId, attempt } = job.data;

  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) return { skipped: 'booking no longer exists' };
  if (booking.status !== 'PENDING') return { skipped: `booking is now ${booking.status}` };
  if (booking.latitude == null || booking.longitude == null) return { skipped: 'no job location on file' };

  const candidates = await workerService.matchNearbyWorkers(booking.category, booking.latitude, booking.longitude);

  if (candidates.length > 0) {
    await Promise.all(
      candidates.map((c: { userId: string }) =>
        notificationService.notify(
          c.userId,
          'BOOKING',
          'Job still available nearby',
          `The ${booking.category} job you were notified about is still unclaimed. First to accept gets it.`,
          { bookingId }
        )
      )
    );
  }

  if (attempt < env.BOOKING_MATCH_MAX_ATTEMPTS) {
    await scheduleBookingMatchRetry(bookingId, attempt + 1);
  } else {
    logger.info(`Booking ${bookingId} still unaccepted after ${attempt} match-retry attempts — giving up on auto re-notification`);
  }

  return { renotified: candidates.length };
}

let worker: Worker | null = null;

export function startBookingMatchWorker(): Worker {
  if (worker) return worker;

  worker = new Worker(BOOKING_MATCH_QUEUE, processBookingMatchRetry, { connection: redisConnection, concurrency: 2 });

  worker.on('failed', (job: Job | undefined, err: Error) => {
    logger.error('Booking-match retry job failed', { jobId: job?.id, error: err.message });
  });

  return worker;
}

/** Gracefully finishes any in-flight job before closing — used on server shutdown. */
export async function closeBookingMatchWorker(): Promise<void> {
  if (worker) {
    await worker.close();
    worker = null;
  }
}
