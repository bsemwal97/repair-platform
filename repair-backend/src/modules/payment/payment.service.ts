import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { getPaymentGateway } from '../../utils/paymentGateway';
import { notificationService } from '../notification/notification.service';
import { PaymentMethod, PaymentType } from '@prisma/client';

export class PaymentService {
  /** Creates a gateway order and a PENDING payment record. */
  async initiate(bookingId: string, userId: string, type: PaymentType, amount: number, method: PaymentMethod) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw ApiError.notFound('Booking not found');
    if (booking.customerId !== userId) {
      throw ApiError.forbidden('Only the customer on this booking can initiate payment');
    }

    const gateway = getPaymentGateway(method);
    const order = await gateway.createOrder(amount, 'INR', bookingId);

    const payment = await prisma.payment.create({
      data: {
        bookingId,
        type,
        amount,
        method,
        status: 'PENDING',
        gatewayProvider: order.provider,
        gatewayOrderId: order.orderId,
      },
    });

    return { payment, gatewayOrderId: order.orderId, provider: order.provider };
  }

  /**
   * Confirms payment after client-side gateway checkout completes.
   * Funds are HELD in escrow until the job is marked COMPLETED.
   */
  async confirmAndHold(paymentId: string, userId: string, gatewayOrderId: string, gatewayPaymentId: string) {
    const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { booking: true } });
    if (!payment) throw ApiError.notFound('Payment not found');
    if (payment.booking.customerId !== userId) {
      throw ApiError.forbidden('You do not have access to this payment');
    }
    if (payment.gatewayOrderId !== gatewayOrderId) {
      throw ApiError.badRequest('Order ID mismatch');
    }

    const gateway = getPaymentGateway(payment.method);
    const verified = await gateway.verifyPayment(gatewayOrderId, gatewayPaymentId);
    if (!verified) throw ApiError.badRequest('Payment verification failed');

    const updated = await prisma.payment.update({
      where: { id: paymentId },
      data: { status: 'HELD', gatewayPaymentId, heldAt: new Date() },
    });

    await notificationService.notify(
      payment.booking.customerId,
      'PAYMENT',
      'Payment received',
      `Your ₹${payment.amount} ${payment.type.toLowerCase()} payment has been received and held securely until job completion.`,
      { bookingId: payment.bookingId, paymentId }
    );
    if (payment.booking.primaryWorkerId) {
      await notificationService.notify(
        payment.booking.primaryWorkerId,
        'PAYMENT',
        'Customer payment confirmed',
        `The customer's ₹${payment.amount} payment has been confirmed for this booking.`,
        { bookingId: payment.bookingId, paymentId }
      );
    }

    return updated;
  }

  /** Releases escrow-held funds to the worker once the booking is COMPLETED. */
  async release(paymentId: string) {
    const payment = await prisma.payment.findUnique({ where: { id: paymentId }, include: { booking: true } });
    if (!payment) throw ApiError.notFound('Payment not found');
    if (payment.status !== 'HELD') {
      throw ApiError.badRequest(`Cannot release a payment that is ${payment.status}`);
    }
    if (payment.booking.status !== 'COMPLETED') {
      throw ApiError.badRequest('Booking must be COMPLETED before releasing payment');
    }

    return prisma.payment.update({
      where: { id: paymentId },
      data: { status: 'RELEASED', releasedAt: new Date() },
    });
  }

  /** Refunds a HELD or PENDING payment — used on booking cancellation. */
  async refund(paymentId: string) {
    const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw ApiError.notFound('Payment not found');
    if (payment.status !== 'HELD' && payment.status !== 'PENDING') {
      throw ApiError.badRequest(`Cannot refund a payment that is already ${payment.status}`);
    }

    const gateway = getPaymentGateway(payment.method);
    if (payment.gatewayPaymentId) {
      await gateway.refund(payment.gatewayPaymentId, Number(payment.amount));
    }

    return prisma.payment.update({
      where: { id: paymentId },
      data: { status: 'REFUNDED', refundedAt: new Date() },
    });
  }

  async listForBooking(bookingId: string, userId: string, userRole: string) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { workers: true } });
    if (!booking) throw ApiError.notFound('Booking not found');

    const isParticipant =
      booking.customerId === userId ||
      booking.primaryWorkerId === userId ||
      booking.workers.some((w: { workerId: string }) => w.workerId === userId);

    if (!isParticipant && userRole !== 'ADMIN') {
      throw ApiError.forbidden('You do not have access to this booking\'s payments');
    }

    return prisma.payment.findMany({ where: { bookingId }, orderBy: { createdAt: 'desc' } });
  }
}

export const paymentService = new PaymentService();
