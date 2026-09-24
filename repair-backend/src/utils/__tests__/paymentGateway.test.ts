import { getPaymentGateway } from '../paymentGateway';
import { logger } from '../logger';

jest.mock('../logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

describe('paymentGateway', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getPaymentGateway routing', () => {
    it('routes CARD payments to the Stripe gateway', async () => {
      const gateway = getPaymentGateway('CARD');
      const order = await gateway.createOrder(500, 'INR', 'receipt-1');
      expect(order.provider).toBe('stripe');
    });

    it.each(['UPI', 'NET_BANKING', 'WALLET'] as const)(
      'routes %s payments to the Razorpay gateway',
      async (method) => {
        const gateway = getPaymentGateway(method);
        const order = await gateway.createOrder(500, 'INR', 'receipt-1');
        expect(order.provider).toBe('razorpay');
      }
    );
  });

  describe('RazorpayGateway (dev stub)', () => {
    const gateway = getPaymentGateway('UPI');

    it('creates an order with a generated orderId and the requested amount', async () => {
      const order = await gateway.createOrder(1000, 'INR', 'booking-1');
      expect(order.orderId).toMatch(/^order_dev_/);
      expect(order.amount).toBe(1000);
      expect(logger.info).toHaveBeenCalled();
    });

    it('auto-approves payment verification in dev', async () => {
      const verified = await gateway.verifyPayment('order_dev_123', 'pay_123');
      expect(verified).toBe(true);
    });

    it('logs a refund without throwing', async () => {
      await expect(gateway.refund('pay_123', 500)).resolves.toBeUndefined();
      expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('500'));
    });
  });

  describe('StripeGateway (dev stub)', () => {
    const gateway = getPaymentGateway('CARD');

    it('creates a payment intent with a generated orderId and the requested amount', async () => {
      const order = await gateway.createOrder(2000, 'USD', 'booking-2');
      expect(order.orderId).toMatch(/^pi_dev_/);
      expect(order.amount).toBe(2000);
    });

    it('auto-approves payment verification in dev', async () => {
      const verified = await gateway.verifyPayment('pi_dev_456', 'pay_456');
      expect(verified).toBe(true);
    });

    it('logs a refund without throwing', async () => {
      await expect(gateway.refund('pay_456', 750)).resolves.toBeUndefined();
    });
  });
});
