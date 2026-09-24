jest.mock('../../../config/database', () => ({
  prisma: {
    booking: {
      findUnique: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    payment: {
      findMany: jest.fn(),
    },
    workerProfile: {
      findUnique: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    bookingWorker: {
      create: jest.fn(),
    },
  },
}));

jest.mock('../../payment/payment.service', () => ({
  paymentService: { refund: jest.fn() },
}));

jest.mock('../../notification/notification.service', () => ({
  notificationService: { notify: jest.fn() },
}));

jest.mock('../../../queues/bookingMatch.queue', () => ({
  scheduleBookingMatchRetry: jest.fn(),
}));

jest.mock('../../worker/worker.service', () => ({
  workerService: { matchNearbyWorkers: jest.fn() },
}));

jest.mock('../../../utils/notificationProviders', () => ({
  smsProvider: { send: jest.fn() },
}));

jest.mock('../../../utils/otpCode', () => ({
  generateSixDigitCode: jest.fn(() => '123456'),
  hashCode: jest.fn(async (code: string) => `hashed-${code}`),
  compareCode: jest.fn(async (code: string, hash: string) => hash === `hashed-${code}`),
}));

import { prisma } from '../../../config/database';
import { paymentService } from '../../payment/payment.service';
import { notificationService } from '../../notification/notification.service';
import { workerService } from '../../worker/worker.service';
import { bookingService } from '../booking.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPaymentService = paymentService as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockNotify = notificationService.notify as jest.Mock;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockMatchNearbyWorkers = workerService.matchNearbyWorkers as jest.Mock;

const baseBooking = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'booking-1',
  customerId: 'customer-1',
  primaryWorkerId: 'worker-1',
  status: 'ACCEPTED',
  workers: [],
  payments: [],
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('BookingService.cancel', () => {
  it('auto-refunds a HELD payment on cancellation (regression test for the v0.7.0 stranded-escrow bug)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.booking.update.mockResolvedValue(baseBooking({ status: 'CANCELLED' }));
    mockPrisma.payment.findMany.mockResolvedValue([{ id: 'payment-1', status: 'HELD' }]);
    mockPaymentService.refund.mockResolvedValue({ id: 'payment-1', status: 'REFUNDED' });

    await bookingService.cancel('booking-1', 'customer-1', 'Change of plans');

    expect(mockPaymentService.refund).toHaveBeenCalledWith('payment-1');
  });

  it('auto-refunds a PENDING payment on cancellation too', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.booking.update.mockResolvedValue(baseBooking({ status: 'CANCELLED' }));
    mockPrisma.payment.findMany.mockResolvedValue([{ id: 'payment-2', status: 'PENDING' }]);

    await bookingService.cancel('booking-1', 'customer-1', 'Change of plans');

    expect(mockPaymentService.refund).toHaveBeenCalledWith('payment-2');
  });

  it('refunds every HELD/PENDING payment when there are multiple', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.booking.update.mockResolvedValue(baseBooking({ status: 'CANCELLED' }));
    mockPrisma.payment.findMany.mockResolvedValue([
      { id: 'payment-1', status: 'HELD' },
      { id: 'payment-2', status: 'PENDING' },
    ]);

    await bookingService.cancel('booking-1', 'customer-1', 'Change of plans');

    expect(mockPaymentService.refund).toHaveBeenCalledTimes(2);
    expect(mockPaymentService.refund).toHaveBeenCalledWith('payment-1');
    expect(mockPaymentService.refund).toHaveBeenCalledWith('payment-2');
  });

  it('a refund failure does not prevent the booking from being marked CANCELLED', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.booking.update.mockResolvedValue(baseBooking({ status: 'CANCELLED' }));
    mockPrisma.payment.findMany.mockResolvedValue([{ id: 'payment-1', status: 'HELD' }]);
    mockPaymentService.refund.mockRejectedValue(new Error('Gateway timeout'));

    const result = await bookingService.cancel('booking-1', 'customer-1', 'Change of plans');

    expect(result.status).toBe('CANCELLED');
    expect(mockPrisma.booking.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'CANCELLED' }) })
    );
  });

  it('rejects cancelling an already-COMPLETED booking', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'COMPLETED' }));

    await expect(bookingService.cancel('booking-1', 'customer-1', 'too late')).rejects.toThrow(
      /already completed/i
    );
  });

  it('rejects cancelling an already-CANCELLED booking', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'CANCELLED' }));

    await expect(bookingService.cancel('booking-1', 'customer-1', 'again?')).rejects.toThrow(
      /already cancelled/i
    );
  });

  it('rejects cancellation by a user who is neither the customer nor the assigned worker', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());

    await expect(bookingService.cancel('booking-1', 'random-stranger', 'not my booking')).rejects.toThrow(
      /only the customer or assigned worker/i
    );
  });

  it('allows the assigned worker (not just the customer) to cancel', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.booking.update.mockResolvedValue(baseBooking({ status: 'CANCELLED' }));
    mockPrisma.payment.findMany.mockResolvedValue([]);

    await expect(bookingService.cancel('booking-1', 'worker-1', 'cannot make it')).resolves.toBeDefined();
  });

  it('does not attempt to refund a RELEASED payment (nothing to refund — already paid out)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.booking.update.mockResolvedValue(baseBooking({ status: 'CANCELLED' }));
    // findMany is called with a status-in filter — the mock simulates the DB
    // correctly excluding RELEASED payments from the result set.
    mockPrisma.payment.findMany.mockResolvedValue([]);

    await bookingService.cancel('booking-1', 'customer-1', 'reason');

    expect(mockPrisma.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: { in: ['HELD', 'PENDING'] } }),
      })
    );
    expect(mockPaymentService.refund).not.toHaveBeenCalled();
  });
});

describe('BookingService.create', () => {
  const validInput = {
    category: 'Electrician',
    type: 'SCHEDULED' as const,
    pricingType: 'HOURLY' as const,
    materialIncluded: false,
    addressText: '123 MG Road',
    estimatedCost: 500,
  };

  it('rejects when the preferred worker does not exist', async () => {
    mockPrisma.workerProfile.findUnique.mockResolvedValue(null);

    await expect(
      bookingService.create('customer-1', { ...validInput, preferredWorkerId: 'missing-worker' })
    ).rejects.toThrow(/preferred worker not found/i);
  });

  it('rejects when the preferred worker is not available or not KYC-verified', async () => {
    mockPrisma.workerProfile.findUnique.mockResolvedValue({ isAvailable: false, kycStatus: 'VERIFIED' });

    await expect(
      bookingService.create('customer-1', { ...validInput, preferredWorkerId: 'worker-1' })
    ).rejects.toThrow(/not currently available/i);
  });

  it('creates successfully with a valid, available, verified preferred worker', async () => {
    mockPrisma.workerProfile.findUnique.mockResolvedValue({ isAvailable: true, kycStatus: 'VERIFIED' });
    mockPrisma.booking.create.mockResolvedValue({ id: 'booking-1', ...validInput });

    const result = await bookingService.create('customer-1', { ...validInput, preferredWorkerId: 'worker-1' });

    expect(result.id).toBe('booking-1');
    expect(mockMatchNearbyWorkers).not.toHaveBeenCalled(); // preferred worker set -> no auto-matching
  });

  it('triggers auto-matching for an INSTANT booking with no preferred worker and known coordinates', async () => {
    mockPrisma.booking.create.mockResolvedValue({ id: 'booking-1', ...validInput, type: 'INSTANT' });
    mockMatchNearbyWorkers.mockResolvedValue([{ userId: 'candidate-1' }, { userId: 'candidate-2' }]);

    await bookingService.create('customer-1', {
      ...validInput,
      type: 'INSTANT',
      latitude: 18.5,
      longitude: 73.8,
    });

    expect(mockMatchNearbyWorkers).toHaveBeenCalledWith('Electrician', 18.5, 73.8);
    expect(mockNotify).toHaveBeenCalledTimes(2);
    expect(mockNotify).toHaveBeenCalledWith('candidate-1', 'BOOKING', expect.any(String), expect.any(String), {
      bookingId: 'booking-1',
    });
  });

  it('does NOT trigger auto-matching for a SCHEDULED booking even with coordinates and no preferred worker', async () => {
    mockPrisma.booking.create.mockResolvedValue({ id: 'booking-1', ...validInput });

    await bookingService.create('customer-1', { ...validInput, latitude: 18.5, longitude: 73.8 });

    expect(mockMatchNearbyWorkers).not.toHaveBeenCalled();
  });

  it('does NOT trigger auto-matching for an INSTANT booking with no coordinates provided', async () => {
    mockPrisma.booking.create.mockResolvedValue({ id: 'booking-1', ...validInput, type: 'INSTANT' });

    await bookingService.create('customer-1', { ...validInput, type: 'INSTANT' });

    expect(mockMatchNearbyWorkers).not.toHaveBeenCalled();
  });

  it('a matching-engine failure never blocks booking creation itself (best-effort convenience only)', async () => {
    mockPrisma.booking.create.mockResolvedValue({ id: 'booking-1', ...validInput, type: 'INSTANT' });
    mockMatchNearbyWorkers.mockRejectedValue(new Error('matching engine down'));

    const result = await bookingService.create('customer-1', {
      ...validInput,
      type: 'INSTANT',
      latitude: 18.5,
      longitude: 73.8,
    });

    expect(result.id).toBe('booking-1');
  });
});

describe('BookingService.getByIdForUser — access control', () => {
  it('allows the customer to view their own booking', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());

    await expect(bookingService.getByIdForUser('booking-1', 'customer-1', 'CUSTOMER')).resolves.toBeDefined();
  });

  it('allows an assigned team-member worker (not just the primary worker)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      baseBooking({ primaryWorkerId: 'lead-1', workers: [{ workerId: 'assistant-1' }] })
    );

    await expect(bookingService.getByIdForUser('booking-1', 'assistant-1', 'WORKER')).resolves.toBeDefined();
  });

  it('allows ADMIN regardless of participation', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());

    await expect(bookingService.getByIdForUser('booking-1', 'random-admin', 'ADMIN')).resolves.toBeDefined();
  });

  it('rejects a stranger with no relation to the booking (IDOR check)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());

    await expect(bookingService.getByIdForUser('booking-1', 'random-stranger', 'CUSTOMER')).rejects.toThrow(
      /do not have access/i
    );
  });
});

describe('BookingService.accept', () => {
  it('rejects accepting a booking that is not PENDING', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'ACCEPTED' }));

    await expect(bookingService.accept('booking-1', 'worker-2')).rejects.toThrow(/already accepted/i);
  });

  it('assigns the worker, flips status to ACCEPTED, and notifies the customer', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'PENDING' }));
    mockPrisma.booking.update.mockResolvedValue(baseBooking({ status: 'ACCEPTED', primaryWorkerId: 'worker-2' }));

    const result = await bookingService.accept('booking-1', 'worker-2');

    expect(result.primaryWorkerId).toBe('worker-2');
    expect(mockNotify).toHaveBeenCalledWith('customer-1', 'BOOKING', 'Booking accepted', expect.any(String), {
      bookingId: 'booking-1',
    });
  });
});

describe('BookingService.assignWorker', () => {
  it('rejects when the requester is not the lead (primary) worker on the booking', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ primaryWorkerId: 'lead-1' }));

    await expect(
      bookingService.assignWorker('booking-1', 'not-the-lead', 'assistant-1', 'ASSISTANT')
    ).rejects.toThrow(/only the lead worker/i);
  });

  it('allows the lead worker to add a team member', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ primaryWorkerId: 'lead-1' }));
    mockPrisma.bookingWorker.create.mockResolvedValue({ id: 'bw-1', workerId: 'assistant-1', role: 'ASSISTANT' });

    const result = await bookingService.assignWorker('booking-1', 'lead-1', 'assistant-1', 'ASSISTANT');

    expect(result.workerId).toBe('assistant-1');
  });
});

describe('BookingService — OTP-gated start flow', () => {
  it('requestStartOtp rejects when the booking is not ACCEPTED', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'PENDING' }));

    await expect(bookingService.requestStartOtp('booking-1')).rejects.toThrow(/must be accepted/i);
  });

  it('requestStartOtp sends the code to the customer and stores its hash', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'ACCEPTED' }));
    mockPrisma.user.findUnique.mockResolvedValue({ phone: '9876543210' });
    mockPrisma.booking.update.mockResolvedValue({});

    const result = await bookingService.requestStartOtp('booking-1');

    expect(result.sentTo).toBe('9876543210');
    expect(mockPrisma.booking.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ startOtpHash: 'hashed-123456' }) })
    );
  });

  it('verifyStartOtp rejects when no OTP was ever requested', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ startOtpHash: null, startOtpExpiresAt: null }));

    await expect(bookingService.verifyStartOtp('booking-1', '123456')).rejects.toThrow(/no start otp/i);
  });

  it('verifyStartOtp rejects an expired OTP', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      baseBooking({ startOtpHash: 'hashed-123456', startOtpExpiresAt: new Date(Date.now() - 1000) })
    );

    await expect(bookingService.verifyStartOtp('booking-1', '123456')).rejects.toThrow(/expired/i);
  });

  it('verifyStartOtp rejects an incorrect code', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      baseBooking({ startOtpHash: 'hashed-123456', startOtpExpiresAt: new Date(Date.now() + 100000) })
    );

    await expect(bookingService.verifyStartOtp('booking-1', '999999')).rejects.toThrow(/incorrect start otp/i);
  });

  it('verifyStartOtp flips status to IN_PROGRESS and notifies the customer on success', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      baseBooking({ startOtpHash: 'hashed-123456', startOtpExpiresAt: new Date(Date.now() + 100000) })
    );
    mockPrisma.booking.update.mockResolvedValue(baseBooking({ status: 'IN_PROGRESS' }));

    const result = await bookingService.verifyStartOtp('booking-1', '123456');

    expect(result.status).toBe('IN_PROGRESS');
    expect(mockNotify).toHaveBeenCalledWith('customer-1', 'JOB_STARTED', 'Job started', expect.any(String), {
      bookingId: 'booking-1',
    });
  });
});

describe('BookingService — OTP-gated completion flow', () => {
  it('requestCompletionOtp rejects when the booking is not IN_PROGRESS', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'ACCEPTED' }));

    await expect(bookingService.requestCompletionOtp('booking-1')).rejects.toThrow(/must be in_progress/i);
  });

  it('verifyCompletionOtp rejects an incorrect code', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      baseBooking({ completionOtpHash: 'hashed-123456', completionOtpExpiresAt: new Date(Date.now() + 100000) })
    );

    await expect(bookingService.verifyCompletionOtp('booking-1', '000000')).rejects.toThrow(
      /incorrect completion otp/i
    );
  });

  it('verifyCompletionOtp completes the booking, uses estimatedCost as a fallback when no finalCost is given, and sends both notifications', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      baseBooking({
        completionOtpHash: 'hashed-123456',
        completionOtpExpiresAt: new Date(Date.now() + 100000),
        estimatedCost: 500,
      })
    );
    mockPrisma.booking.update.mockResolvedValue(baseBooking({ status: 'COMPLETED', finalCost: 500 }));

    const result = await bookingService.verifyCompletionOtp('booking-1', '123456');

    expect(result.status).toBe('COMPLETED');
    expect(mockNotify).toHaveBeenCalledTimes(2);
    expect(mockNotify).toHaveBeenCalledWith('customer-1', 'JOB_FINISHED', expect.any(String), expect.any(String), {
      bookingId: 'booking-1',
    });
    expect(mockNotify).toHaveBeenCalledWith(
      'customer-1',
      'REVIEW_REMINDER',
      expect.any(String),
      expect.any(String),
      { bookingId: 'booking-1' }
    );
  });

  it('verifyCompletionOtp uses an explicit finalCost over the estimate when one is supplied', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      baseBooking({
        completionOtpHash: 'hashed-123456',
        completionOtpExpiresAt: new Date(Date.now() + 100000),
        estimatedCost: 500,
      })
    );
    mockPrisma.booking.update.mockImplementation(({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve({ ...baseBooking(), status: 'COMPLETED', finalCost: data.finalCost })
    );

    const result = await bookingService.verifyCompletionOtp('booking-1', '123456', 650);

    expect(result.finalCost).toBe(650);
  });
});
