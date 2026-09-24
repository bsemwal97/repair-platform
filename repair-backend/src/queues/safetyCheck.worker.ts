import { Worker, Job } from 'bullmq';
import { redisConnection } from '../config/redis';
import { prisma } from '../config/database';
import { safetyService } from '../modules/safety/safety.service';
import { logger } from '../utils/logger';
import { SAFETY_SCAN_QUEUE } from './safetyCheck.queue';

/**
 * Processes the periodic 'scan' job: finds every booking currently
 * IN_PROGRESS with an active tracking session and runs the same
 * safetyService.runSafetyCheck used by the manual admin-trigger endpoint —
 * one code path for both, so behavior is identical whether triggered by
 * the scheduler or by a human.
 */
async function processScan(job: Job): Promise<{ scanned: number; escalated: number }> {
  const activeBookings = await prisma.booking.findMany({
    where: { status: 'IN_PROGRESS', trackingSession: { monitoringActive: true } },
    select: { id: true },
  });

  let escalated = 0;
  for (const booking of activeBookings) {
    try {
      const result = await safetyService.runSafetyCheck(booking.id);
      if (result.escalated) escalated++;
    } catch (err) {
      logger.error('Safety scan failed for booking', {
        bookingId: booking.id,
        jobId: job.id,
        error: err instanceof Error ? err.message : err,
      });
    }
  }

  return { scanned: activeBookings.length, escalated };
}

let worker: Worker | null = null;

export function startSafetyCheckWorker(): Worker {
  if (worker) return worker;

  worker = new Worker(SAFETY_SCAN_QUEUE, processScan, { connection: redisConnection, concurrency: 1 });

  worker.on('completed', (job: Job, result: { scanned: number; escalated: number }) => {
    if (result.escalated > 0) {
      logger.info(`Safety scan complete: ${result.scanned} bookings checked, ${result.escalated} escalated`);
    }
  });
  worker.on('failed', (job: Job | undefined, err: Error) => {
    logger.error('Safety scan job failed', { jobId: job?.id, error: err.message });
  });

  return worker;
}

/** Gracefully finishes any in-flight job before closing — used on server shutdown. */
export async function closeSafetyCheckWorker(): Promise<void> {
  if (worker) {
    await worker.close();
    worker = null;
  }
}
