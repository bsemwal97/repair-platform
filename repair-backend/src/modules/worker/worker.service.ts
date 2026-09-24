import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { haversineDistanceKm } from '../../utils/geo';
import { cached } from '../../utils/cache';

const SEARCH_CACHE_TTL_SECONDS = 30;

type PortfolioType = 'IMAGE' | 'VIDEO' | 'CERTIFICATE';

const FIELD_BY_TYPE: Record<PortfolioType, 'portfolioImages' | 'portfolioVideos' | 'certificates'> = {
  IMAGE: 'portfolioImages',
  VIDEO: 'portfolioVideos',
  CERTIFICATE: 'certificates',
};

export class WorkerService {
  async getByUserId(userId: string) {
    const profile = await prisma.workerProfile.findUnique({ where: { userId } });
    if (!profile) throw ApiError.notFound('Worker profile not found');
    return profile;
  }

  async update(userId: string, data: Record<string, unknown>) {
    const profile = await prisma.workerProfile.findUnique({ where: { userId } });
    if (!profile) throw ApiError.notFound('Worker profile not found');

    return prisma.workerProfile.update({ where: { userId }, data });
  }

  async addPortfolioItem(userId: string, type: PortfolioType, url: string) {
    const profile = await prisma.workerProfile.findUnique({ where: { userId } });
    if (!profile) throw ApiError.notFound('Worker profile not found');

    const field = FIELD_BY_TYPE[type];
    return prisma.workerProfile.update({
      where: { userId },
      data: { [field]: { push: url } },
    });
  }

  async removePortfolioItem(userId: string, type: PortfolioType, url: string) {
    const profile = await prisma.workerProfile.findUnique({ where: { userId } });
    if (!profile) throw ApiError.notFound('Worker profile not found');

    const field = FIELD_BY_TYPE[type];
    const current = (profile as unknown as Record<string, string[]>)[field] || [];

    return prisma.workerProfile.update({
      where: { userId },
      data: { [field]: current.filter((item) => item !== url) },
    });
  }

  /** Public listing — used by customers browsing workers. Only surfaces safe fields. */
  async searchAvailable(category?: string) {
    const cacheKey = `worker-search:${category ?? 'all'}`;

    return cached(cacheKey, SEARCH_CACHE_TTL_SECONDS, () =>
      prisma.workerProfile.findMany({
        where: {
          isAvailable: true,
          kycStatus: 'VERIFIED',
          ...(category ? { categories: { has: category } } : {}),
        },
        select: {
          id: true,
          categories: true,
          skills: true,
          languages: true,
          experienceYrs: true,
          bio: true,
          portfolioImages: true,
          hourlyRate: true,
          dailyRate: true,
          serviceRadiusKm: true,
          emergencyAvailable: true,
          ratingAvg: true,
          ratingCount: true,
          user: { select: { fullName: true } },
        },
        orderBy: { ratingAvg: 'desc' },
        take: 50,
      })
    );
  }

  /**
   * Auto-matching engine for instant bookings with no preferred worker.
   * Ranks available, KYC-verified workers in the category by distance from
   * the job location (workers whose base location is outside their own
   * declared service radius are excluded), then by rating.
   *
   * Returns candidate userIds — booking.service notifies the top N and lets
   * them race to accept via the existing accept() flow, rather than
   * force-assigning one worker (keeps the existing accept-based concurrency
   * model intact instead of introducing a second assignment path).
   */
  async matchNearbyWorkers(category: string, latitude: number, longitude: number, limit = 5) {
    const candidates = await prisma.workerProfile.findMany({
      where: {
        isAvailable: true,
        kycStatus: 'VERIFIED',
        categories: { has: category },
        baseLatitude: { not: null },
        baseLongitude: { not: null },
      },
      select: {
        userId: true,
        baseLatitude: true,
        baseLongitude: true,
        serviceRadiusKm: true,
        ratingAvg: true,
      },
    });

    const ranked = candidates
      .map((w: { userId: string; baseLatitude: number | null; baseLongitude: number | null; serviceRadiusKm: number; ratingAvg: unknown }) => {
        const distanceKm = haversineDistanceKm(latitude, longitude, w.baseLatitude as number, w.baseLongitude as number);
        return { userId: w.userId, distanceKm, ratingAvg: Number(w.ratingAvg), serviceRadiusKm: w.serviceRadiusKm };
      })
      .filter((w: { distanceKm: number; serviceRadiusKm: number }) => w.distanceKm <= w.serviceRadiusKm)
      .sort((a: { distanceKm: number; ratingAvg: number }, b: { distanceKm: number; ratingAvg: number }) => {
        // Primary sort: nearest first. Tie-break: higher rating first.
        if (Math.abs(a.distanceKm - b.distanceKm) > 0.5) return a.distanceKm - b.distanceKm;
        return b.ratingAvg - a.ratingAvg;
      })
      .slice(0, limit);

    return ranked;
  }
}

export const workerService = new WorkerService();
