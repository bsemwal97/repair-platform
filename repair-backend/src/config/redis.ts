import IORedis from 'ioredis';
import { env } from './env';
import { logger } from '../utils/logger';

/**
 * Shared Redis connection for BullMQ. `maxRetriesPerRequest: null` is
 * required by BullMQ. `lazyConnect` + `retryStrategy` capped at a few
 * attempts means a missing Redis in local dev logs a warning once instead
 * of retrying forever or crashing the process — the safety-check scheduler
 * degrades to "not running" rather than taking the whole API down with it.
 */
export const redisConnection = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  lazyConnect: true,
  retryStrategy: (times: number) => {
    if (times > 3) {
      logger.warn('Redis unreachable after 3 attempts — safety-check scheduler will not run. Other features are unaffected.');
      return null; // stop retrying
    }
    return Math.min(times * 500, 2000);
  },
});

redisConnection.on('error', (err: Error) => {
  logger.warn('Redis connection error (scheduler-only impact)', { message: err.message });
});
