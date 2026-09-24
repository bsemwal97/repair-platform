jest.mock('../../config/database', () => ({
  prisma: { booking: { findUnique: jest.fn() } },
}));

import { prisma } from '../../config/database';
import { assertBookingParticipant } from '../bookingAccess';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('assertBookingParticipant', () => {
  it('throws 404 when the booking does not exist', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(null);

    await expect(assertBookingParticipant('booking-1', 'user-1')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('resolves and returns the booking when the user is the customer', async () => {
    const booking = { id: 'booking-1', customerId: 'user-1', primaryWorkerId: null, workers: [] };
    mockPrisma.booking.findUnique.mockResolvedValue(booking);

    const result = await assertBookingParticipant('booking-1', 'user-1');

    expect(result).toBe(booking);
  });

  it('resolves when the user is the primary worker', async () => {
    const booking = { id: 'booking-1', customerId: 'customer-1', primaryWorkerId: 'user-1', workers: [] };
    mockPrisma.booking.findUnique.mockResolvedValue(booking);

    await expect(assertBookingParticipant('booking-1', 'user-1')).resolves.toBe(booking);
  });

  it('resolves when the user is an assigned team member (not the primary worker)', async () => {
    const booking = {
      id: 'booking-1',
      customerId: 'customer-1',
      primaryWorkerId: 'lead-worker',
      workers: [{ workerId: 'user-1' }],
    };
    mockPrisma.booking.findUnique.mockResolvedValue(booking);

    await expect(assertBookingParticipant('booking-1', 'user-1')).resolves.toBe(booking);
  });

  it('throws 403 when the user is not a participant', async () => {
    const booking = { id: 'booking-1', customerId: 'customer-1', primaryWorkerId: 'worker-1', workers: [] };
    mockPrisma.booking.findUnique.mockResolvedValue(booking);

    await expect(assertBookingParticipant('booking-1', 'stranger')).rejects.toMatchObject({ statusCode: 403 });
  });

  it('queries with the workers relation included, so the assigned-team-member check has data to check', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      customerId: 'user-1',
      primaryWorkerId: null,
      workers: [],
    });

    await assertBookingParticipant('booking-1', 'user-1');

    expect(mockPrisma.booking.findUnique).toHaveBeenCalledWith({
      where: { id: 'booking-1' },
      include: { workers: true },
    });
  });
});
