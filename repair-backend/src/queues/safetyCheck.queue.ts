import { Queue } from 'bullmq';
import { redisConnection } from '../config/redis';
import { env } from '../config/env';
import { logger } from '../utils/logger';

export const SAFETY_SCAN_QUEUE = 'safety-scan';
const REPEATABLE_JOB_ID = 'safety-scan-repeatable';

let _safetyScanQueue: Queue | null = null;

/**
 * Lazily creates the BullMQ Queue on first actual use. Importing this module
 * must never open a network connection as a side effect — merely requiring
 * `admin.service.ts` (which imports this file for the queue-status endpoint)
 * previously triggered a live Redis connection attempt at module-load time,
 * even in contexts that never call anything queue-related (tooling, tests,
 * scripts). Matches the same lazy-singleton pattern already used by
 * `startSafetyCheckWorker` in safetyCheck.worker.ts.
 */
function getSafetyScanQueue(): Queue {
  if (!_safetyScanQueue) {
    _safetyScanQueue = new Queue(SAFETY_SCAN_QUEUE, { connection: redisConnection });
  }
  return _safetyScanQueue;
}

interface QueueStatusReachable {
  reachable: true;
  isPaused: boolean;
  counts: Record<string, number>;
  scheduledIntervalMs: string | number | null;
  nextRunAt: string | null;
}

interface QueueStatusUnreachable {
  reachable: false;
  error: string;
}

export type QueueStatus = QueueStatusReachable | QueueStatusUnreachable;

/**
 * Read-only queue health snapshot for the admin observability endpoint.
 * Returns null (rather than throwing) if Redis is unreachable — the
 * scheduler already degrades gracefully, so its status endpoint should too.
 */
export async function getSafetyScanQueueStatus(): Promise<QueueStatus> {
  try {
    const [counts, isPaused, repeatableJobs] = await Promise.all([
      getSafetyScanQueue().getJobCounts('active', 'waiting', 'completed', 'failed', 'delayed'),
      getSafetyScanQueue().isPaused(),
      getSafetyScanQueue().getRepeatableJobs(),
    ]);

    return {
      reachable: true,
      isPaused,
      counts,
      scheduledIntervalMs: repeatableJobs[0]?.every ?? null,
      nextRunAt: repeatableJobs[0]?.next ? new Date(repeatableJobs[0].next).toISOString() : null,
    };
  } catch (err) {
    return {
      reachable: false,
      error: err instanceof Error ? err.message : 'Unknown error connecting to Redis',
    };
  }
}

/**
 * Schedules the repeatable safety-scan job (idempotent — safe to call on
 * every server boot; BullMQ dedupes by job id + repeat pattern).
 *
 * Design: a single periodic "scan all IN_PROGRESS bookings" job rather than
 * one repeatable job per booking. Simpler lifecycle (nothing to add/remove
 * when a booking starts or finishes) at the cost of a slightly less precise
 * per-booking schedule — acceptable for a 5-minute safety check cadence.
 */
export async function scheduleSafetyScan(): Promise<void> {
  try {
    await getSafetyScanQueue().add(
      'scan',
      {},
      {
        jobId: REPEATABLE_JOB_ID,
        repeat: { every: env.SAFETY_CHECK_INTERVAL_MS },
        removeOnComplete: { count: 20 },
        removeOnFail: { count: 50 },
      }
    );
    logger.info(`Safety-check scheduler active — scanning every ${env.SAFETY_CHECK_INTERVAL_MS / 1000}s`);
  } catch (err) {
    logger.warn('Could not schedule safety-check scanner (Redis likely unreachable) — continuing without it', {
      error: err instanceof Error ? err.message : err,
    });
  }
}
