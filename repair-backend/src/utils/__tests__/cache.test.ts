// Mock ioredis so these tests never attempt a real network connection.
// A single shared fake client instance is returned by `new IORedis(...)`
// every time, so tests can configure its get/set behavior directly.
const mockRedisClient = {
  get: jest.fn(),
  set: jest.fn(),
  on: jest.fn(),
};

jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => mockRedisClient);
});

jest.mock('../../config/env', () => ({
  env: { REDIS_URL: 'redis://localhost:6379' },
}));

import { getCached, setCached, cached } from '../cache';

beforeEach(() => {
  jest.clearAllMocks();
});

describe('getCached', () => {
  it('returns the parsed value on a cache hit', async () => {
    mockRedisClient.get.mockResolvedValue(JSON.stringify({ foo: 'bar' }));

    const result = await getCached<{ foo: string }>('some-key');

    expect(result).toEqual({ foo: 'bar' });
  });

  it('returns null on a cache miss (no value stored)', async () => {
    mockRedisClient.get.mockResolvedValue(null);

    const result = await getCached('missing-key');

    expect(result).toBeNull();
  });

  it('returns null (never throws) when Redis errors', async () => {
    mockRedisClient.get.mockRejectedValue(new Error('Connection refused'));

    const result = await getCached('any-key');

    expect(result).toBeNull();
  });
});

describe('setCached', () => {
  it('writes the JSON-serialized value with the given TTL', async () => {
    mockRedisClient.set.mockResolvedValue('OK');

    await setCached('my-key', { a: 1 }, 60);

    expect(mockRedisClient.set).toHaveBeenCalledWith('my-key', JSON.stringify({ a: 1 }), 'EX', 60);
  });

  it('swallows errors rather than throwing (a cache write must never fail the caller)', async () => {
    mockRedisClient.set.mockRejectedValue(new Error('Connection refused'));

    await expect(setCached('my-key', { a: 1 }, 60)).resolves.toBeUndefined();
  });
});

describe('cached (get-or-compute)', () => {
  it('returns the cached value without calling compute on a hit', async () => {
    mockRedisClient.get.mockResolvedValue(JSON.stringify('cached-value'));
    const compute = jest.fn().mockResolvedValue('fresh-value');

    const result = await cached('key', 30, compute);

    expect(result).toBe('cached-value');
    expect(compute).not.toHaveBeenCalled();
  });

  it('calls compute and caches the result on a miss', async () => {
    mockRedisClient.get.mockResolvedValue(null);
    mockRedisClient.set.mockResolvedValue('OK');
    const compute = jest.fn().mockResolvedValue('fresh-value');

    const result = await cached('key', 30, compute);

    expect(result).toBe('fresh-value');
    expect(compute).toHaveBeenCalledTimes(1);
    expect(mockRedisClient.set).toHaveBeenCalledWith('key', JSON.stringify('fresh-value'), 'EX', 30);
  });

  it('still calls compute and returns its result if Redis is entirely unreachable', async () => {
    mockRedisClient.get.mockRejectedValue(new Error('Connection refused'));
    mockRedisClient.set.mockRejectedValue(new Error('Connection refused'));
    const compute = jest.fn().mockResolvedValue('fresh-value');

    const result = await cached('key', 30, compute);

    expect(result).toBe('fresh-value');
    expect(compute).toHaveBeenCalledTimes(1);
  });
});
