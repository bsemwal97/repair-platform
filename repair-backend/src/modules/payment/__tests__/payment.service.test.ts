jest.mock('../../../config/database', () => ({
  prisma: {
    booking: { findUnique: jest.fn() },
    payment: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
  },
}));

jest.mock('../../../utils/paymentGateway', () => ({
  getPaymentGateway: jest.fn(),
}));

jest.mock('../../notification/notification.service', () => ({
  notificationService: { notify: jest.fn() },
}));

import { prisma } from '../../../config/database';
import { getPaymentGateway } from '../../../utils/paymentGateway';
import { notificationService } from '../../notification/notification.service';
import { paymentService } from '../payment.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockGetGateway = getPaymentGateway as jest.Mock;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockNotify = notificationService.notify as jest.Mock;

const basePayment = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'payment-1',
  bookingId: 'booking-1',
  amount: 500,
  type: 'ADVANCE',
  method: 'UPI',
  status: 'PENDING',
  gatewayOrderId: 'order-1',
  gatewayPaymentId: null,
  booking: { customerId: 'customer-1', primaryWorkerId: 'worker-1', status: 'IN_PROGRESS' },
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('PaymentService.initiate', () => {
  it('rejects a customer initiating payment on a booking they do not own (IDOR check)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({ id: 'booking-1', customerId: 'someone-else' });

    await expect(
      paymentService.initiate('booking-1', 'attacker-1', 'ADVANCE', 500, 'UPI')
    ).rejects.toThrow(/only the customer/i);
  });

  it('throws 404 when the booking does not exist', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(null);

    await expect(
      paymentService.initiate('missing-booking', 'customer-1', 'ADVANCE', 500, 'UPI')
    ).rejects.toThrow(/not found/i);
  });

  it('creates a PENDING payment record with the gateway order details for the true owner', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({ id: 'booking-1', customerId: 'customer-1' });
    mockGetGateway.mockReturnValue({
      createOrder: jest.fn().mockResolvedValue({ provider: 'razorpay', orderId: 'order-xyz', amount: 500 }),
    });
    mockPrisma.payment.create.mockResolvedValue(basePayment({ gatewayOrderId: 'order-xyz' }));

    const result = await paymentService.initiate('booking-1', 'customer-1', 'ADVANCE', 500, 'UPI');

    expect(result.gatewayOrderId).toBe('order-xyz');
    expect(mockPrisma.payment.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'PENDING', bookingId: 'booking-1' }) })
    );
  });
});

describe('PaymentService.confirmAndHold', () => {
  it('rejects confirming a payment belonging to a different customer (IDOR check)', async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(basePayment());

    await expect(
      paymentService.confirmAndHold('payment-1', 'attacker-1', 'order-1', 'gw-payment-1')
    ).rejects.toThrow(/do not have access/i);
  });

  it('rejects when the gateway order ID does not match (prevents confirming with a forged order id)', async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(basePayment());

    await expect(
      paymentService.confirmAndHold('payment-1', 'customer-1', 'wrong-order-id', 'gw-payment-1')
    ).rejects.toThrow(/order id mismatch/i);
  });

  it('rejects when the gateway fails to verify the payment', async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(basePayment());
    mockGetGateway.mockReturnValue({ verifyPayment: jest.fn().mockResolvedValue(false) });

    await expect(
      paymentService.confirmAndHold('payment-1', 'customer-1', 'order-1', 'gw-payment-1')
    ).rejects.toThrow(/verification failed/i);
  });

  it('holds the payment and notifies both customer and worker on success', async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(basePayment());
    mockGetGateway.mockReturnValue({ verifyPayment: jest.fn().mockResolvedValue(true) });
    mockPrisma.payment.update.mockResolvedValue(basePayment({ status: 'HELD' }));

    const result = await paymentService.confirmAndHold('payment-1', 'customer-1', 'order-1', 'gw-payment-1');

    expect(result.status).toBe('HELD');
    expect(mockNotify).toHaveBeenCalledTimes(2);
    expect(mockNotify).toHaveBeenCalledWith('customer-1', 'PAYMENT', expect.any(String), expect.any(String), expect.any(Object));
    expect(mockNotify).toHaveBeenCalledWith('worker-1', 'PAYMENT', expect.any(String), expect.any(String), expect.any(Object));
  });

  it('does not notify a worker when no primaryWorkerId is assigned yet', async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(
      basePayment({ booking: { customerId: 'customer-1', primaryWorkerId: null, status: 'PENDING' } })
    );
    mockGetGateway.mockReturnValue({ verifyPayment: jest.fn().mockResolvedValue(true) });
    mockPrisma.payment.update.mockResolvedValue(basePayment({ status: 'HELD' }));

    await paymentService.confirmAndHold('payment-1', 'customer-1', 'order-1', 'gw-payment-1');

    expect(mockNotify).toHaveBeenCalledTimes(1);
  });
});

describe('PaymentService.release', () => {
  it('rejects releasing a payment that is not HELD', async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(basePayment({ status: 'PENDING' }));

    await expect(paymentService.release('payment-1')).rejects.toThrow(/cannot release/i);
  });

  it('rejects releasing before the booking is COMPLETED', async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(
      basePayment({ status: 'HELD', booking: { customerId: 'c1', primaryWorkerId: 'w1', status: 'IN_PROGRESS' } })
    );

    await expect(paymentService.release('payment-1')).rejects.toThrow(/must be completed/i);
  });

  it('releases a HELD payment once the booking is COMPLETED', async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(
      basePayment({ status: 'HELD', booking: { customerId: 'c1', primaryWorkerId: 'w1', status: 'COMPLETED' } })
    );
    mockPrisma.payment.update.mockResolvedValue(basePayment({ status: 'RELEASED' }));

    const result = await paymentService.release('payment-1');
    expect(result.status).toBe('RELEASED');
  });
});

describe('PaymentService.refund', () => {
  it('rejects refunding an already-REFUNDED payment', async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(basePayment({ status: 'REFUNDED' }));

    await expect(paymentService.refund('payment-1')).rejects.toThrow(/already/i);
  });

  it('rejects refunding a RELEASED payment (money already paid out — cannot claw back here)', async () => {
    mockPrisma.payment.findUnique.mockResolvedValue(basePayment({ status: 'RELEASED' }));

    await expect(paymentService.refund('payment-1')).rejects.toThrow(/already/i);
  });

  it('calls the gateway refund when a gatewayPaymentId exists', async () => {
    const gatewayRefund = jest.fn().mockResolvedValue(undefined);
    mockPrisma.payment.findUnique.mockResolvedValue(basePayment({ status: 'HELD', gatewayPaymentId: 'gw-1' }));
    mockGetGateway.mockReturnValue({ refund: gatewayRefund });
    mockPrisma.payment.update.mockResolvedValue(basePayment({ status: 'REFUNDED' }));

    await paymentService.refund('payment-1');

    expect(gatewayRefund).toHaveBeenCalledWith('gw-1', 500);
  });

  it('skips the gateway call when no gatewayPaymentId exists yet (payment never confirmed)', async () => {
    const gatewayRefund = jest.fn();
    mockPrisma.payment.findUnique.mockResolvedValue(basePayment({ status: 'PENDING', gatewayPaymentId: null }));
    mockGetGateway.mockReturnValue({ refund: gatewayRefund });
    mockPrisma.payment.update.mockResolvedValue(basePayment({ status: 'REFUNDED' }));

    await paymentService.refund('payment-1');

    expect(gatewayRefund).not.toHaveBeenCalled();
  });
});

describe('PaymentService.listForBooking', () => {
  it('allows the customer to view their own booking payments', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      customerId: 'customer-1',
      primaryWorkerId: 'worker-1',
      workers: [],
    });
    mockPrisma.payment.findMany.mockResolvedValue([]);

    await expect(paymentService.listForBooking('booking-1', 'customer-1', 'CUSTOMER')).resolves.toEqual([]);
  });

  it('allows an assigned team-member worker (not just the primary worker) to view payments', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      customerId: 'customer-1',
      primaryWorkerId: 'lead-worker-1',
      workers: [{ workerId: 'assistant-1' }],
    });
    mockPrisma.payment.findMany.mockResolvedValue([]);

    await expect(paymentService.listForBooking('booking-1', 'assistant-1', 'WORKER')).resolves.toEqual([]);
  });

  it('allows ADMIN to view any booking payments regardless of participation', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      customerId: 'customer-1',
      primaryWorkerId: 'worker-1',
      workers: [],
    });
    mockPrisma.payment.findMany.mockResolvedValue([]);

    await expect(paymentService.listForBooking('booking-1', 'random-admin', 'ADMIN')).resolves.toEqual([]);
  });

  it('rejects a stranger with no relation to the booking (IDOR check)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      customerId: 'customer-1',
      primaryWorkerId: 'worker-1',
      workers: [],
    });

    await expect(paymentService.listForBooking('booking-1', 'random-stranger', 'CUSTOMER')).rejects.toThrow(
      /do not have access/i
    );
  });
});
