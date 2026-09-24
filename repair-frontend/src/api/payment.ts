import { apiClient, ApiResponse } from './client';
import { Payment, PaymentMethod } from '../types';

interface InitiateResult {
  payment: Payment;
  gatewayOrderId: string;
  provider: string;
}

export const paymentApi = {
  async initiate(bookingId: string, type: 'ADVANCE' | 'FINAL', amount: number, method: PaymentMethod) {
    const { data } = await apiClient.post<ApiResponse<InitiateResult>>(
      `/payments/bookings/${bookingId}/initiate`,
      { type, amount, method }
    );
    return data.data;
  },

  async confirm(paymentId: string, gatewayOrderId: string, gatewayPaymentId: string) {
    const { data } = await apiClient.post<ApiResponse<Payment>>(`/payments/${paymentId}/confirm`, {
      gatewayOrderId,
      gatewayPaymentId,
    });
    return data.data;
  },

  async listForBooking(bookingId: string) {
    const { data } = await apiClient.get<ApiResponse<Payment[]>>(`/payments/bookings/${bookingId}`);
    return data.data;
  },
};
