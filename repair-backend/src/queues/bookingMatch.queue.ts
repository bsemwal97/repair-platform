import { Queue } from 'bullmq';
import { redisConnection } from '../config/redis';
import { env } from '../config/env';
import { logger } from '../utils/logger';

export const BOOKING_MATCH_QUEUE = 'booking-match-retry';

let _bookingMatchQueue: Queue | null = null;

/**
 * Lazily creates the BullMQ Queue on first actual use — same pattern as
 * safetyCheck.queue.ts's getSafetyScanQueue(). A module-scope `new Queue(...)`
 * previously caused a real Redis connection attempt merely by importing
 * admin.service.ts (see CHANGELOG v0.11.0 / this session's fix); this queue
 * follows the corrected pattern from the start.
 */
function getBookingMatchQueue(): Queue {
  if (!_bookingMatchQueue) {
    _bookingMatchQueue = new Queue(BOOKING_MATCH_QUEUE, { connection: redisConnection });
  }
  return _bookingMatchQueue;
}

export interface BookingMatchRetryPayload {
  bookingId: string;
  attempt: number;
}

/**
 * Schedules a delayed re-match/re-notify check for an instant booking that
 * hasn't been accepted yet. Each attempt is a distinct delayed job (unique
 * jobId per bookingId+attempt, so BullMQ doesn't dedupe consecutive retries
 * for the same booking). The worker decides whether to notify again and
 * whether to schedule a further attempt — this function only ever adds ONE
 * job per call, keeping the scheduling decision entirely in the processor.
 */
export async function scheduleBookingMatchRetry(bookingId: string, attempt: number): Promise<void> {
  try {
    await getBookingMatchQueue().add(
      'retry',
      { bookingId, attempt } as BookingMatchRetryPayload,
      {
        jobId: `booking-match-${bookingId}-attempt-${attempt}`,
        delay: env.BOOKING_MATCH_RETRY_DELAY_MS,
        removeOnComplete: { count: 50 },
        removeOnFail: { count: 50 },
      }
    );
  } catch (err) {
    // Best-effort convenience feature — a scheduling failure must never
    // affect the booking itself (same principle as the initial notify call
    // in booking.service.create).
    logger.warn('Could not schedule booking-match retry (Redis likely unreachable)', {
      bookingId,
      attempt,
      error: err instanceof Error ? err.message : err,
    });
  }
}
