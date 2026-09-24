jest.mock('../../config/database', () => ({
  prisma: {
    booking: { findUnique: jest.fn() },
  },
}));

jest.mock('../../modules/worker/worker.service', () => ({
  workerService: { matchNearbyWorkers: jest.fn() },
}));

jest.mock('../../modules/notification/notification.service', () => ({
  notificationService: { notify: jest.fn() },
}));

jest.mock('../bookingMatch.queue', () => ({
  BOOKING_MATCH_QUEUE: 'booking-match-retry',
  scheduleBookingMatchRetry: jest.fn(),
}));

import { processBookingMatchRetry } from '../bookingMatch.worker';
import { prisma } from '../../config/database';
import { workerService } from '../../modules/worker/worker.service';
import { notificationService } from '../../modules/notification/notification.service';
import { scheduleBookingMatchRetry } from '../bookingMatch.queue';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockWorkerService = workerService as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockNotificationService = notificationService as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockSchedule = scheduleBookingMatchRetry as any;

function makeJob(bookingId: string, attempt: number) {
  return { data: { bookingId, attempt } } as never;
}

describe('processBookingMatchRetry', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('skips if the booking no longer exists', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(null);

    const result = await processBookingMatchRetry(makeJob('booking-1', 1));

    expect(result).toEqual({ skipped: 'booking no longer exists' });
    expect(mockWorkerService.matchNearbyWorkers).not.toHaveBeenCalled();
  });

  it('skips if the booking is no longer PENDING (already accepted/cancelled)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({ status: 'ACCEPTED' });

    const result = await processBookingMatchRetry(makeJob('booking-1', 1));

    expect(result).toEqual({ skipped: 'booking is now ACCEPTED' });
    expect(mockWorkerService.matchNearbyWorkers).not.toHaveBeenCalled();
  });

  it('skips if the booking has no job location on file', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({ status: 'PENDING', latitude: null, longitude: null });

    const result = await processBookingMatchRetry(makeJob('booking-1', 1));

    expect(result).toEqual({ skipped: 'no job location on file' });
  });

  it('re-notifies the current candidate pool and schedules the next attempt when still under the max', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      status: 'PENDING',
      latitude: 18.52,
      longitude: 73.85,
      category: 'Electrician',
    });
    mockWorkerService.matchNearbyWorkers.mockResolvedValue([{ userId: 'worker-a' }, { userId: 'worker-b' }]);

    const result = await processBookingMatchRetry(makeJob('booking-1', 1));

    expect(mockNotificationService.notify).toHaveBeenCalledTimes(2);
    expect(mockNotificationService.notify).toHaveBeenCalledWith(
      'worker-a',
      'BOOKING',
      expect.any(String),
      expect.stringContaining('Electrician'),
      { bookingId: 'booking-1' }
    );
    expect(mockSchedule).toHaveBeenCalledWith('booking-1', 2);
    expect(result).toEqual({ renotified: 2 });
  });

  it('does not notify anyone if no candidates are currently available, but still schedules a further retry', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      status: 'PENDING',
      latitude: 18.52,
      longitude: 73.85,
      category: 'Plumber',
    });
    mockWorkerService.matchNearbyWorkers.mockResolvedValue([]);

    const result = await processBookingMatchRetry(makeJob('booking-1', 1));

    expect(mockNotificationService.notify).not.toHaveBeenCalled();
    expect(mockSchedule).toHaveBeenCalledWith('booking-1', 2);
    expect(result).toEqual({ renotified: 0 });
  });

  it('gives up (no further retry scheduled) once BOOKING_MATCH_MAX_ATTEMPTS is reached', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      status: 'PENDING',
      latitude: 18.52,
      longitude: 73.85,
      category: 'Electrician',
    });
    mockWorkerService.matchNearbyWorkers.mockResolvedValue([{ userId: 'worker-a' }]);

    // env.ts defaults BOOKING_MATCH_MAX_ATTEMPTS to 3 when unset (see jest.setup.js / env.ts fallback).
    const result = await processBookingMatchRetry(makeJob('booking-1', 3));

    expect(mockSchedule).not.toHaveBeenCalled();
    expect(result).toEqual({ renotified: 1 });
  });
});
