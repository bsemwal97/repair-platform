import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { haversineDistanceKm } from '../../utils/geo';
import { assertBookingParticipant as assertParticipant } from '../../utils/bookingAccess';

export class TrackingService {
  /** Consent must be given (by either party) before any GPS data is recorded. */
  async giveConsent(bookingId: string, userId: string, estimatedDurationMin?: number) {
    await assertParticipant(bookingId, userId);

    return prisma.jobTrackingSession.upsert({
      where: { bookingId },
      create: {
        bookingId,
        consentGiven: true,
        consentGivenAt: new Date(),
        estimatedDurationMin,
      },
      update: {
        consentGiven: true,
        consentGivenAt: new Date(),
        ...(estimatedDurationMin ? { estimatedDurationMin } : {}),
      },
    });
  }

  async recordArrival(bookingId: string, userId: string) {
    const booking = await assertParticipant(bookingId, userId);
    if (booking.status !== 'ACCEPTED' && booking.status !== 'IN_PROGRESS') {
      throw ApiError.badRequest('Arrival can only be recorded for an accepted or active booking');
    }

    const session = await prisma.jobTrackingSession.findUnique({ where: { bookingId } });
    if (!session || !session.consentGiven) {
      throw ApiError.badRequest('Tracking consent has not been given for this booking');
    }

    return prisma.jobTrackingSession.update({
      where: { bookingId },
      data: { arrivalAt: new Date() },
    });
  }

  /** Records a GPS ping — only while the job is IN_PROGRESS and consent is on. */
  async ping(bookingId: string, userId: string, latitude: number, longitude: number, accuracyM?: number) {
    const booking = await assertParticipant(bookingId, userId);
    if (booking.status !== 'IN_PROGRESS') {
      throw ApiError.badRequest('Location tracking is only active while the job is in progress');
    }

    const session = await prisma.jobTrackingSession.findUnique({ where: { bookingId } });
    if (!session || !session.consentGiven) {
      throw ApiError.forbidden('Tracking consent has not been given for this booking');
    }

    const [ping] = await prisma.$transaction([
      prisma.locationPing.create({
        data: { bookingId, userId, latitude, longitude, accuracyM },
      }),
      prisma.jobTrackingSession.update({
        where: { bookingId },
        data: {
          lastPingAt: new Date(),
          lastKnownLat: latitude,
          lastKnownLng: longitude,
          lastCheckInAt: new Date(), // a ping counts as an implicit "I'm OK" signal
          currentEscalationLevel: null, // any fresh ping clears prior escalation
        },
      }),
    ]);

    if (!session.jobStartAt) {
      await prisma.jobTrackingSession.update({ where: { bookingId }, data: { jobStartAt: new Date() } });
    }

    return ping;
  }

  async startBreak(bookingId: string, userId: string) {
    await assertParticipant(bookingId, userId);
    return prisma.jobTrackingSession.update({
      where: { bookingId },
      data: { breakStartAt: new Date(), breakEndAt: null },
    });
  }

  async endBreak(bookingId: string, userId: string) {
    await assertParticipant(bookingId, userId);
    const session = await prisma.jobTrackingSession.findUnique({ where: { bookingId } });
    if (!session?.breakStartAt) throw ApiError.badRequest('No break is currently in progress');

    const breakSeconds = Math.floor((Date.now() - session.breakStartAt.getTime()) / 1000);

    return prisma.jobTrackingSession.update({
      where: { bookingId },
      data: {
        breakEndAt: new Date(),
        totalBreakSeconds: session.totalBreakSeconds + breakSeconds,
      },
    });
  }

  async recordFinish(bookingId: string, userId: string) {
    await assertParticipant(bookingId, userId);
    return prisma.jobTrackingSession.update({
      where: { bookingId },
      data: { finishAt: new Date(), monitoringActive: false },
    });
  }

  async getRouteHistory(bookingId: string, userId: string) {
    await assertParticipant(bookingId, userId);
    return prisma.locationPing.findMany({
      where: { bookingId },
      orderBy: { recordedAt: 'asc' },
    });
  }

  /** Powers the live job monitoring dashboard. */
  async getLiveStatus(bookingId: string, userId: string) {
    const booking = await assertParticipant(bookingId, userId);
    const session = await prisma.jobTrackingSession.findUnique({ where: { bookingId } });
    if (!session) throw ApiError.notFound('Tracking session not found for this booking');

    const pings = await prisma.locationPing.findMany({
      where: { bookingId },
      orderBy: { recordedAt: 'asc' },
      select: { latitude: true, longitude: true },
    });

    let distanceCoveredKm = 0;
    for (let i = 1; i < pings.length; i++) {
      distanceCoveredKm += haversineDistanceKm(
        pings[i - 1].latitude,
        pings[i - 1].longitude,
        pings[i].latitude,
        pings[i].longitude
      );
    }

    const elapsedMin = session.jobStartAt
      ? Math.floor((Date.now() - session.jobStartAt.getTime()) / 60000)
      : 0;
    const completionPercentage = session.estimatedDurationMin
      ? Math.min(100, Math.round((elapsedMin / session.estimatedDurationMin) * 100))
      : null;

    return {
      bookingId,
      status: booking.status,
      liveLocation:
        session.lastKnownLat && session.lastKnownLng
          ? { latitude: session.lastKnownLat, longitude: session.lastKnownLng }
          : null,
      lastPingAt: session.lastPingAt,
      elapsedMinutes: elapsedMin,
      distanceCoveredKm: Math.round(distanceCoveredKm * 100) / 100,
      totalBreakSeconds: session.totalBreakSeconds,
      completionPercentage,
      arrivalAt: session.arrivalAt,
      jobStartAt: session.jobStartAt,
      finishAt: session.finishAt,
    };
  }
}

export const trackingService = new TrackingService();
