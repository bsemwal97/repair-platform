import { logger } from './logger';

/**
 * Payment gateway abstraction. Real Razorpay/Stripe keys are not configured
 * in this scaffold — swap the console-logging stubs below for real SDK calls
 * once merchant accounts are ready. The booking/payment DB flow (escrow-style
 * hold -> release) already works end-to-end with these stubs.
 */

export interface PaymentOrder {
  provider: 'razorpay' | 'stripe';
  orderId: string;
  amount: number;
}

interface PaymentGateway {
  createOrder(amount: number, currency: string, receipt: string): Promise<PaymentOrder>;
  /** Called after the client confirms payment — verify signature/webhook in production. */
  verifyPayment(orderId: string, paymentId: string, signature?: string): Promise<boolean>;
  refund(paymentId: string, amount: number): Promise<void>;
}

/**
 * TODO (production): replace with real Razorpay client, e.g.:
 *
 * import Razorpay from 'razorpay';
 * const rzp = new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET });
 * const order = await rzp.orders.create({ amount: amount * 100, currency, receipt });
 */
class RazorpayGateway implements PaymentGateway {
  async createOrder(amount: number, currency: string, receipt: string): Promise<PaymentOrder> {
    const orderId = `order_dev_${Date.now()}`;
    logger.info(`[DEV RAZORPAY] Created order ${orderId} for ₹${amount} (${currency}), receipt ${receipt}`);
    return { provider: 'razorpay', orderId, amount };
  }

  async verifyPayment(orderId: string): Promise<boolean> {
    logger.info(`[DEV RAZORPAY] Verifying payment for order ${orderId} — auto-approved in dev`);
    return true;
  }

  async refund(paymentId: string, amount: number): Promise<void> {
    logger.info(`[DEV RAZORPAY] Refunding ₹${amount} for payment ${paymentId}`);
  }
}

/**
 * TODO (production): replace with real Stripe client for international cards, e.g.:
 *
 * import Stripe from 'stripe';
 * const stripe = new Stripe(env.STRIPE_SECRET_KEY);
 * const intent = await stripe.paymentIntents.create({ amount: amount * 100, currency });
 */
class StripeGateway implements PaymentGateway {
  async createOrder(amount: number, currency: string, receipt: string): Promise<PaymentOrder> {
    const orderId = `pi_dev_${Date.now()}`;
    logger.info(`[DEV STRIPE] Created payment intent ${orderId} for ${amount} ${currency}, receipt ${receipt}`);
    return { provider: 'stripe', orderId, amount };
  }

  async verifyPayment(orderId: string): Promise<boolean> {
    logger.info(`[DEV STRIPE] Verifying payment intent ${orderId} — auto-approved in dev`);
    return true;
  }

  async refund(paymentId: string, amount: number): Promise<void> {
    logger.info(`[DEV STRIPE] Refunding ${amount} for payment ${paymentId}`);
  }
}

export function getPaymentGateway(method: 'UPI' | 'CARD' | 'NET_BANKING' | 'WALLET'): PaymentGateway {
  // UPI/net-banking/wallet route through Razorpay (India-first); international cards via Stripe.
  return method === 'CARD' ? new StripeGateway() : new RazorpayGateway();
}
