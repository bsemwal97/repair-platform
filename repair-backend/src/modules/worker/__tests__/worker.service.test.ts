jest.mock('../../../config/database', () => ({
  prisma: {
    workerProfile: {
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
  },
}));

// Deterministic cache mock: by default behaves like an always-miss cache
// (compute always runs), so existing assertions on the underlying Prisma
// call are unaffected. A dedicated describe block below overrides this to
// verify the cache-hit short-circuit path explicitly.
jest.mock('../../../utils/cache', () => ({
  cached: jest.fn((_key: string, _ttl: number, compute: () => Promise<unknown>) => compute()),
}));

import { prisma } from '../../../config/database';
import { cached } from '../../../utils/cache';
import { workerService } from '../worker.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
const mockCached = cached as jest.Mock;

// Pune coordinates as the job location for all matching tests.
const JOB_LAT = 18.5204;
const JOB_LNG = 73.8567;

const candidate = (overrides: Partial<Record<string, unknown>> = {}) => ({
  userId: 'worker-1',
  baseLatitude: JOB_LAT,
  baseLongitude: JOB_LNG,
  serviceRadiusKm: 10,
  ratingAvg: 4.5,
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('WorkerService.matchNearbyWorkers', () => {
  it('returns an empty list when no candidates exist', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([]);

    const result = await workerService.matchNearbyWorkers('Electrician', JOB_LAT, JOB_LNG);
    expect(result).toEqual([]);
  });

  it('excludes a worker whose base location is outside their own declared service radius', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([
      candidate({ userId: 'far-worker', baseLatitude: 19.076, baseLongitude: 72.8777, serviceRadiusKm: 5 }), // Mumbai, ~120km from Pune, radius only 5km
    ]);

    const result = await workerService.matchNearbyWorkers('Electrician', JOB_LAT, JOB_LNG);
    expect(result).toEqual([]);
  });

  it('includes a worker within their service radius of the job location', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([candidate({ userId: 'near-worker', serviceRadiusKm: 10 })]);

    const result = await workerService.matchNearbyWorkers('Electrician', JOB_LAT, JOB_LNG);
    expect(result).toHaveLength(1);
    expect(result[0].userId).toBe('near-worker');
  });

  it('ranks the nearer of two workers first', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([
      candidate({ userId: 'far-but-in-range', baseLatitude: 18.6, baseLongitude: 73.9, serviceRadiusKm: 50, ratingAvg: 5 }),
      candidate({ userId: 'very-near', baseLatitude: 18.521, baseLongitude: 73.857, serviceRadiusKm: 50, ratingAvg: 3 }),
    ]);

    const result = await workerService.matchNearbyWorkers('Electrician', JOB_LAT, JOB_LNG);
    expect(result[0].userId).toBe('very-near');
  });

  it('tie-breaks by rating when distances are within 0.5km of each other', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([
      candidate({ userId: 'lower-rated', baseLatitude: JOB_LAT, baseLongitude: JOB_LNG, ratingAvg: 3.0 }),
      candidate({ userId: 'higher-rated', baseLatitude: JOB_LAT, baseLongitude: JOB_LNG, ratingAvg: 4.8 }),
    ]);

    const result = await workerService.matchNearbyWorkers('Electrician', JOB_LAT, JOB_LNG);
    expect(result[0].userId).toBe('higher-rated');
  });

  it('respects the limit parameter', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([
      candidate({ userId: 'w1' }),
      candidate({ userId: 'w2' }),
      candidate({ userId: 'w3' }),
    ]);

    const result = await workerService.matchNearbyWorkers('Electrician', JOB_LAT, JOB_LNG, 2);
    expect(result).toHaveLength(2);
  });

  it('queries only isAvailable, KYC-VERIFIED workers with a set base location in the requested category', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([]);

    await workerService.matchNearbyWorkers('Plumber', JOB_LAT, JOB_LNG);

    expect(mockPrisma.workerProfile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isAvailable: true,
          kycStatus: 'VERIFIED',
          categories: { has: 'Plumber' },
          baseLatitude: { not: null },
          baseLongitude: { not: null },
        }),
      })
    );
  });
});

describe('WorkerService.update', () => {
  it('throws 404 when the worker profile does not exist', async () => {
    mockPrisma.workerProfile.findUnique.mockResolvedValue(null);

    await expect(workerService.update('missing-user', { bio: 'test' })).rejects.toThrow(/not found/i);
  });

  it('updates an existing profile', async () => {
    mockPrisma.workerProfile.findUnique.mockResolvedValue({ userId: 'worker-1' });
    mockPrisma.workerProfile.update.mockResolvedValue({ userId: 'worker-1', bio: 'Updated bio' });

    const result = await workerService.update('worker-1', { bio: 'Updated bio' });
    expect(result.bio).toBe('Updated bio');
  });
});

describe('WorkerService.addPortfolioItem / removePortfolioItem', () => {
  it('pushes a new portfolio image URL', async () => {
    mockPrisma.workerProfile.findUnique.mockResolvedValue({ userId: 'worker-1', portfolioImages: [] });
    mockPrisma.workerProfile.update.mockResolvedValue({ userId: 'worker-1', portfolioImages: ['https://x.com/a.jpg'] });

    await workerService.addPortfolioItem('worker-1', 'IMAGE', 'https://x.com/a.jpg');

    expect(mockPrisma.workerProfile.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { portfolioImages: { push: 'https://x.com/a.jpg' } } })
    );
  });

  it('removes a portfolio item by filtering it out of the existing array', async () => {
    mockPrisma.workerProfile.findUnique.mockResolvedValue({
      userId: 'worker-1',
      portfolioImages: ['https://x.com/a.jpg', 'https://x.com/b.jpg'],
    });
    mockPrisma.workerProfile.update.mockResolvedValue({ userId: 'worker-1', portfolioImages: ['https://x.com/b.jpg'] });

    await workerService.removePortfolioItem('worker-1', 'IMAGE', 'https://x.com/a.jpg');

    expect(mockPrisma.workerProfile.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { portfolioImages: ['https://x.com/b.jpg'] } })
    );
  });
});

describe('WorkerService.getByUserId', () => {
  it('throws 404 when no worker profile exists for the user', async () => {
    mockPrisma.workerProfile.findUnique.mockResolvedValue(null);

    await expect(workerService.getByUserId('user-1')).rejects.toThrow(/not found/i);
  });

  it('returns the profile when it exists', async () => {
    mockPrisma.workerProfile.findUnique.mockResolvedValue({ userId: 'user-1', hourlyRate: 300 });

    const result = await workerService.getByUserId('user-1');

    expect(result.hourlyRate).toBe(300);
  });
});

describe('WorkerService.searchAvailable', () => {
  it('only returns isAvailable, KYC-VERIFIED workers', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([]);

    await workerService.searchAvailable();

    expect(mockPrisma.workerProfile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isAvailable: true, kycStatus: 'VERIFIED' } })
    );
  });

  it('applies a category filter when provided', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([]);

    await workerService.searchAvailable('Electrician');

    expect(mockPrisma.workerProfile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isAvailable: true, kycStatus: 'VERIFIED', categories: { has: 'Electrician' } },
      })
    );
  });

  it('returns the cached value and never touches the DB on a cache hit', async () => {
    const cachedResult = [{ id: 'cached-worker' }];
    mockCached.mockResolvedValueOnce(cachedResult);

    const result = await workerService.searchAvailable('Plumber');

    expect(result).toBe(cachedResult);
    expect(mockPrisma.workerProfile.findMany).not.toHaveBeenCalled();
  });

  it('uses a distinct cache key per category so results never bleed across categories', async () => {
    mockPrisma.workerProfile.findMany.mockResolvedValue([]);

    await workerService.searchAvailable('Electrician');
    await workerService.searchAvailable('Plumber');
    await workerService.searchAvailable();

    const keysUsed = mockCached.mock.calls.map((call) => call[0]);
    expect(new Set(keysUsed).size).toBe(3);
  });
});
