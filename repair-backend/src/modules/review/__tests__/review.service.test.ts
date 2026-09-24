// Mock the Prisma singleton before importing the service under test — see
// marketplace.service.test.ts for the rationale (Prisma client can't be
// generated in this sandbox; mocking sidesteps that entirely for unit tests).
jest.mock('../../../config/database', () => ({
  prisma: {
    booking: {
      findUnique: jest.fn(),
    },
    review: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    $transaction: jest.fn(async (callback: (tx: unknown) => unknown) => callback(mockTx)),
  },
}));

// Fake transaction client — same jest.fn()s reused so assertions can check
// calls made *inside* the transaction callback (review insert + rating recompute).
const mockTx = {
  review: {
    create: jest.fn(),
    aggregate: jest.fn(),
  },
  workerProfile: {
    updateMany: jest.fn(),
  },
};

import { prisma } from '../../../config/database';
import { reviewService } from '../review.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;

const completedBooking = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'booking-1',
  customerId: 'customer-1',
  primaryWorkerId: 'worker-1',
  status: 'COMPLETED',
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('ReviewService.submitReview', () => {
  it('throws 404 when the booking does not exist', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(null);

    await expect(reviewService.submitReview('booking-1', 'customer-1', 5)).rejects.toThrow(/not found/i);
  });

  it('rejects a review from someone who is not the customer on the booking (IDOR check)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(completedBooking({ customerId: 'someone-else' }));

    await expect(reviewService.submitReview('booking-1', 'customer-1', 5)).rejects.toThrow(
      /only the customer on this booking/i
    );
  });

  it('rejects reviewing a booking that is not yet completed', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(completedBooking({ status: 'IN_PROGRESS' }));

    await expect(reviewService.submitReview('booking-1', 'customer-1', 5)).rejects.toThrow(
      /after it is marked completed/i
    );
  });

  it('rejects reviewing a booking with no assigned worker', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(completedBooking({ primaryWorkerId: null }));

    await expect(reviewService.submitReview('booking-1', 'customer-1', 5)).rejects.toThrow(
      /no assigned worker/i
    );
  });

  it('rejects a duplicate review for the same booking', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(completedBooking());
    mockPrisma.review.findUnique.mockResolvedValue({ id: 'existing-review' });

    await expect(reviewService.submitReview('booking-1', 'customer-1', 5)).rejects.toThrow(
      /already reviewed/i
    );
  });

  it('creates the review and recomputes the worker rating atomically in one transaction', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(completedBooking());
    mockPrisma.review.findUnique.mockResolvedValue(null);
    mockTx.review.create.mockResolvedValue({ id: 'review-1', rating: 4, workerId: 'worker-1' });
    mockTx.review.aggregate.mockResolvedValue({ _avg: { rating: 4.5 }, _count: 8 });
    mockTx.workerProfile.updateMany.mockResolvedValue({ count: 1 });

    const result = (await reviewService.submitReview('booking-1', 'customer-1', 4, 'Great work')) as {
      id: string;
    };

    expect(result.id).toBe('review-1');
    expect(mockTx.review.create).toHaveBeenCalledWith({
      data: { bookingId: 'booking-1', customerId: 'customer-1', workerId: 'worker-1', rating: 4, comment: 'Great work' },
    });
    // Rating recompute must be derived from a fresh aggregate over ALL reviews,
    // not incrementally patched — this is what keeps it from drifting.
    expect(mockTx.review.aggregate).toHaveBeenCalledWith({
      where: { workerId: 'worker-1' },
      _avg: { rating: true },
      _count: true,
    });
    expect(mockTx.workerProfile.updateMany).toHaveBeenCalledWith({
      where: { userId: 'worker-1' },
      data: { ratingAvg: 4.5, ratingCount: 8 },
    });
  });

  it('rounds the recomputed average to 2 decimal places', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(completedBooking());
    mockPrisma.review.findUnique.mockResolvedValue(null);
    mockTx.review.create.mockResolvedValue({ id: 'review-1' });
    mockTx.review.aggregate.mockResolvedValue({ _avg: { rating: 4.33333333 }, _count: 3 });

    await reviewService.submitReview('booking-1', 'customer-1', 4);

    expect(mockTx.workerProfile.updateMany).toHaveBeenCalledWith({
      where: { userId: 'worker-1' },
      data: { ratingAvg: 4.33, ratingCount: 3 },
    });
  });
});

describe('ReviewService.getForBooking', () => {
  it('throws 404 when no review exists for the booking', async () => {
    mockPrisma.review.findUnique.mockResolvedValue(null);

    await expect(reviewService.getForBooking('booking-1', 'customer-1', 'CUSTOMER')).rejects.toThrow(
      /no review found/i
    );
  });

  it('rejects access from someone who is neither the reviewing customer, the reviewed worker, nor an admin (IDOR check)', async () => {
    mockPrisma.review.findUnique.mockResolvedValue({
      id: 'review-1',
      customerId: 'customer-1',
      workerId: 'worker-1',
    });

    await expect(reviewService.getForBooking('booking-1', 'random-user', 'CUSTOMER')).rejects.toThrow(
      /do not have access/i
    );
  });

  it('allows the reviewed worker to view their own review', async () => {
    mockPrisma.review.findUnique.mockResolvedValue({
      id: 'review-1',
      customerId: 'customer-1',
      workerId: 'worker-1',
    });

    const review = (await reviewService.getForBooking('booking-1', 'worker-1', 'WORKER')) as { id: string };
    expect(review.id).toBe('review-1');
  });

  it('allows an admin to view any review', async () => {
    mockPrisma.review.findUnique.mockResolvedValue({
      id: 'review-1',
      customerId: 'customer-1',
      workerId: 'worker-1',
    });

    const review = (await reviewService.getForBooking('booking-1', 'admin-1', 'ADMIN')) as { id: string };
    expect(review.id).toBe('review-1');
  });
});
