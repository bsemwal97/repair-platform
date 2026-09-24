import { scheduleSafetyScan } from './safetyCheck.queue';
import { startSafetyCheckWorker, closeSafetyCheckWorker } from './safetyCheck.worker';
import { startBookingMatchWorker, closeBookingMatchWorker } from './bookingMatch.worker';
import { redisConnection } from '../config/redis';
import { logger } from '../utils/logger';

/**
 * Boots all background job infrastructure. Failure here is intentionally
 * non-fatal — the REST API must keep serving requests even if Redis is
 * unavailable; only the scheduled safety-check and booking-match-retry
 * features lose automation (the existing manual admin endpoint
 * POST /safety/bookings/:id/run-check still works regardless, and instant
 * bookings still work — they just won't get the delayed re-notification).
 */
export async function initQueues(): Promise<void> {
  try {
    startSafetyCheckWorker();
    startBookingMatchWorker();
    await scheduleSafetyScan();
  } catch (err) {
    logger.warn('Queue initialization failed — background scheduling disabled, API continues normally', {
      error: err instanceof Error ? err.message : err,
    });
  }
}

/**
 * Gracefully closes both workers (letting any in-flight job finish rather
 * than killing it mid-processing) before quitting the shared Redis
 * connection they and the queues run on. Called from server.ts's SIGINT/
 * SIGTERM handler. Every step is independently best-effort — a failure
 * closing one piece must not skip closing the others, and must never throw
 * during shutdown.
 */
export async function closeQueues(): Promise<void> {
  const results = await Promise.allSettled([closeSafetyCheckWorker(), closeBookingMatchWorker()]);
  results.forEach((r) => {
    if (r.status === 'rejected') {
      logger.warn('Error closing a queue worker during shutdown', { error: r.reason });
    }
  });

  try {
    await redisConnection.quit();
  } catch (err) {
    // Already disconnected, or never connected — fine either way on shutdown.
    logger.warn('Error quitting Redis connection during shutdown (likely already closed)', {
      error: err instanceof Error ? err.message : err,
    });
  }
}
