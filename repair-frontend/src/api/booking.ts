import { apiClient, ApiResponse } from './client';
import { Booking, BookingType, PricingType } from '../types';

export interface CreateBookingInput {
  category: string;
  type: BookingType;
  pricingType: PricingType;
  materialIncluded: boolean;
  addressText: string;
  latitude?: number;
  longitude?: number;
  scheduledAt?: string;
  estimatedCost: number;
  preferredWorkerId?: string;
}

export const bookingApi = {
  async create(input: CreateBookingInput) {
    const { data } = await apiClient.post<ApiResponse<Booking>>('/bookings', input);
    return data.data;
  },

  async listMine() {
    const { data } = await apiClient.get<ApiResponse<Booking[]>>('/bookings/me');
    return data.data;
  },

  async listAssignedToMe() {
    const { data } = await apiClient.get<ApiResponse<Booking[]>>('/bookings/worker/me');
    return data.data;
  },

  async getOne(id: string) {
    const { data } = await apiClient.get<ApiResponse<Booking>>(`/bookings/${id}`);
    return data.data;
  },

  async accept(id: string) {
    const { data } = await apiClient.patch<ApiResponse<Booking>>(`/bookings/${id}/accept`);
    return data.data;
  },

  async cancel(id: string, reason: string) {
    const { data } = await apiClient.patch<ApiResponse<Booking>>(`/bookings/${id}/cancel`, { reason });
    return data.data;
  },

  async requestStartOtp(id: string) {
    const { data } = await apiClient.post<ApiResponse<{ sentTo: string; expiresAt: string }>>(
      `/bookings/${id}/start/request-otp`
    );
    return data.data;
  },

  async verifyStartOtp(id: string, code: string) {
    const { data } = await apiClient.post<ApiResponse<Booking>>(`/bookings/${id}/start/verify-otp`, { code });
    return data.data;
  },

  async requestCompletionOtp(id: string) {
    const { data } = await apiClient.post<ApiResponse<{ sentTo: string; expiresAt: string }>>(
      `/bookings/${id}/complete/request-otp`
    );
    return data.data;
  },

  async verifyCompletionOtp(id: string, code: string, finalCost?: number) {
    const { data } = await apiClient.post<ApiResponse<Booking>>(`/bookings/${id}/complete/verify-otp`, {
      code,
      finalCost,
    });
    return data.data;
  },
};
