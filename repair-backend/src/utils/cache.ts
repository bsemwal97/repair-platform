import IORedis from 'ioredis';
import { env } from '../config/env';
import { logger } from './logger';

/**
 * Dedicated cache connection, deliberately separate from `redisConnection`
 * in config/redis.ts. That connection is tuned for BullMQ, which requires
 * `maxRetriesPerRequest: null` (unlimited queuing while disconnected) — fine
 * for background jobs, but wrong for a cache sitting in the request path:
 * an ad-hoc GET/SET on that connection could hang an HTTP request
 * indefinitely if Redis is down. This connection fails fast instead, so a
 * cache miss/error just means "go compute it," never "block the request."
 */
let _cacheClient: IORedis | null = null;

function getCacheClient(): IORedis {
  if (!_cacheClient) {
    _cacheClient = new IORedis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 1500,
      retryStrategy: () => null, // never auto-reconnect-retry; a fresh call will try again on its own
    });
    _cacheClient.on('error', (err: Error) => {
      logger.warn('Cache Redis connection error (cache-only impact, requests fall back to uncached)', {
        message: err.message,
      });
    });
  }
  return _cacheClient;
}

/**
 * Closes the cache Redis connection, if one was ever opened. Safe to call
 * even if the cache was never used (lazyConnect means many short-lived
 * processes, like a single Jest test run, never open a real socket at all).
 * Used by the graceful-shutdown path in server.ts.
 */
export async function closeCacheClient(): Promise<void> {
  if (_cacheClient) {
    await _cacheClient.quit().catch(() => _cacheClient?.disconnect());
    _cacheClient = null;
  }
}

/**
 * Reads a JSON-cached value. Returns null on a genuine cache miss AND on any
 * Redis error — callers should treat both identically (recompute from the
 * source of truth). Never throws.
 */
export async function getCached<T>(key: string): Promise<T | null> {
  try {
    const raw = await getCacheClient().get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (err) {
    logger.warn('Cache read failed, treating as miss', { key, error: err instanceof Error ? err.message : err });
    return null;
  }
}

/**
 * Best-effort cache write. Failures are swallowed — a cache write must
 * never fail the request that computed the value it's trying to store.
 */
export async function setCached(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  try {
    await getCacheClient().set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch (err) {
    logger.warn('Cache write failed, continuing without caching this result', {
      key,
      error: err instanceof Error ? err.message : err,
    });
  }
}

/**
 * Get-or-compute helper: returns the cached value if present, otherwise
 * calls `compute`, caches the result, and returns it. `compute` always runs
 * on any cache-layer failure, so a broken cache degrades to "always fresh,"
 * never to "always broken."
 */
export async function cached<T>(key: string, ttlSeconds: number, compute: () => Promise<T>): Promise<T> {
  const hit = await getCached<T>(key);
  if (hit !== null) return hit;

  const value = await compute();
  await setCached(key, value, ttlSeconds);
  return value;
}
