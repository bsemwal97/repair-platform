jest.mock('../../../config/database', () => ({
  prisma: {
    booking: { findUnique: jest.fn() },
    jobTrackingSession: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    locationPing: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

import { prisma } from '../../../config/database';
import { trackingService } from '../tracking.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;

const baseBooking = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'booking-1',
  customerId: 'customer-1',
  primaryWorkerId: 'worker-1',
  status: 'IN_PROGRESS',
  workers: [],
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('TrackingService — participant access control (shared by every method)', () => {
  it('rejects a stranger with no relation to the booking', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());

    await expect(trackingService.giveConsent('booking-1', 'random-stranger')).rejects.toThrow(
      /not part of this booking/i
    );
  });

  it('allows an assigned team-member worker (not just the primary worker)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      baseBooking({ primaryWorkerId: 'lead-1', workers: [{ workerId: 'assistant-1' }] })
    );
    mockPrisma.jobTrackingSession.upsert.mockResolvedValue({ bookingId: 'booking-1', consentGiven: true });

    await expect(trackingService.giveConsent('booking-1', 'assistant-1')).resolves.toBeDefined();
  });

  it('throws 404 when the booking does not exist', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(null);

    await expect(trackingService.giveConsent('missing-booking', 'customer-1')).rejects.toThrow(/not found/i);
  });
});

describe('TrackingService.recordArrival', () => {
  it('rejects recording arrival on a PENDING (not yet accepted) booking', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'PENDING' }));

    await expect(trackingService.recordArrival('booking-1', 'customer-1')).rejects.toThrow(
      /accepted or active/i
    );
  });

  it('rejects when tracking consent has not been given yet', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'ACCEPTED' }));
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue(null);

    await expect(trackingService.recordArrival('booking-1', 'worker-1')).rejects.toThrow(/consent/i);
  });

  it('records arrival once consent exists and the booking is ACCEPTED', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'ACCEPTED' }));
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({ bookingId: 'booking-1', consentGiven: true });
    mockPrisma.jobTrackingSession.update.mockResolvedValue({ bookingId: 'booking-1', arrivalAt: new Date() });

    const result = await trackingService.recordArrival('booking-1', 'worker-1');
    expect(result.arrivalAt).toBeDefined();
  });
});

describe('TrackingService.ping', () => {
  it('rejects a ping when the booking is not IN_PROGRESS', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'ACCEPTED' }));

    await expect(trackingService.ping('booking-1', 'worker-1', 18.5, 73.8)).rejects.toThrow(
      /only active while the job is in progress/i
    );
  });

  it('rejects a ping when consent was never given (defense in depth even mid-job)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'IN_PROGRESS' }));
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue(null);

    await expect(trackingService.ping('booking-1', 'worker-1', 18.5, 73.8)).rejects.toThrow(/consent/i);
  });

  it('records a ping, updates the session, and sets jobStartAt on the very first ping', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'IN_PROGRESS' }));
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      bookingId: 'booking-1',
      consentGiven: true,
      jobStartAt: null,
    });
    mockPrisma.$transaction.mockResolvedValue([{ id: 'ping-1', latitude: 18.5, longitude: 73.8 }, {}]);
    mockPrisma.jobTrackingSession.update.mockResolvedValue({});

    const result = await trackingService.ping('booking-1', 'worker-1', 18.5, 73.8, 10);

    expect(result).toEqual({ id: 'ping-1', latitude: 18.5, longitude: 73.8 });
    // First ping should additionally stamp jobStartAt via a follow-up update call.
    expect(mockPrisma.jobTrackingSession.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ jobStartAt: expect.any(Date) }) })
    );
  });

  it('does not re-stamp jobStartAt on subsequent pings once it is already set', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'IN_PROGRESS' }));
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      bookingId: 'booking-1',
      consentGiven: true,
      jobStartAt: new Date('2026-01-01'),
    });
    mockPrisma.$transaction.mockResolvedValue([{ id: 'ping-2' }, {}]);

    await trackingService.ping('booking-1', 'worker-1', 18.5, 73.8);

    // The transaction itself always issues one update (for the ping's own
    // lastPingAt/lastKnownLat/etc fields) — only the *separate*, conditional
    // jobStartAt-stamping call should be skipped once jobStartAt is already set.
    expect(mockPrisma.jobTrackingSession.update).toHaveBeenCalledTimes(1);
    expect(mockPrisma.jobTrackingSession.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ jobStartAt: expect.any(Date) }) })
    );
  });
});

describe('TrackingService.endBreak', () => {
  it('rejects ending a break that was never started', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({ bookingId: 'booking-1', breakStartAt: null });

    await expect(trackingService.endBreak('booking-1', 'worker-1')).rejects.toThrow(/no break/i);
  });

  it('accumulates break seconds onto any prior total rather than overwriting it', async () => {
    const breakStartedAt = new Date(Date.now() - 60_000); // 60s ago
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      bookingId: 'booking-1',
      breakStartAt: breakStartedAt,
      totalBreakSeconds: 120,
    });
    mockPrisma.jobTrackingSession.update.mockResolvedValue({});

    await trackingService.endBreak('booking-1', 'worker-1');

    const callArgs = mockPrisma.jobTrackingSession.update.mock.calls[0][0];
    expect(callArgs.data.totalBreakSeconds).toBeGreaterThanOrEqual(120 + 59);
    expect(callArgs.data.totalBreakSeconds).toBeLessThanOrEqual(120 + 61);
  });
});

describe('TrackingService.getLiveStatus', () => {
  it('throws 404 when no tracking session exists yet for the booking', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue(null);

    await expect(trackingService.getLiveStatus('booking-1', 'customer-1')).rejects.toThrow(/not found/i);
  });

  it('computes distance covered across multiple pings via haversine, rounded to 2 decimals', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      jobStartAt: new Date(Date.now() - 30 * 60000), // 30 min ago
      estimatedDurationMin: 60,
      lastKnownLat: 18.53,
      lastKnownLng: 73.85,
      lastPingAt: new Date(),
      totalBreakSeconds: 0,
      arrivalAt: null,
      finishAt: null,
    });
    // Two points ~a few km apart (Pune-area coordinates)
    mockPrisma.locationPing.findMany.mockResolvedValue([
      { latitude: 18.5204, longitude: 73.8567 },
      { latitude: 18.53, longitude: 73.85 },
    ]);

    const status = await trackingService.getLiveStatus('booking-1', 'customer-1');

    expect(status.distanceCoveredKm).toBeGreaterThan(0);
    expect(status.completionPercentage).toBe(50); // 30 of 60 estimated minutes
    expect(status.liveLocation).toEqual({ latitude: 18.53, longitude: 73.85 });
  });

  it('caps completionPercentage at 100 even if elapsed time exceeds the estimate', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      jobStartAt: new Date(Date.now() - 120 * 60000), // 2 hours ago
      estimatedDurationMin: 60,
      lastKnownLat: null,
      lastKnownLng: null,
      lastPingAt: null,
      totalBreakSeconds: 0,
      arrivalAt: null,
      finishAt: null,
    });
    mockPrisma.locationPing.findMany.mockResolvedValue([]);

    const status = await trackingService.getLiveStatus('booking-1', 'customer-1');

    expect(status.completionPercentage).toBe(100);
    expect(status.liveLocation).toBeNull();
  });

  it('returns null completionPercentage when no estimatedDurationMin was ever set', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      jobStartAt: new Date(),
      estimatedDurationMin: null,
      lastKnownLat: null,
      lastKnownLng: null,
      lastPingAt: null,
      totalBreakSeconds: 0,
      arrivalAt: null,
      finishAt: null,
    });
    mockPrisma.locationPing.findMany.mockResolvedValue([]);

    const status = await trackingService.getLiveStatus('booking-1', 'customer-1');

    expect(status.completionPercentage).toBeNull();
  });
});
