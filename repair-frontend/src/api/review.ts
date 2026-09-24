import { apiClient, ApiResponse } from './client';

export interface Review {
  id: string;
  bookingId: string;
  customerId: string;
  workerId: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
  customer?: { fullName: string };
}

export const reviewApi = {
  async submit(bookingId: string, rating: number, comment?: string) {
    const { data } = await apiClient.post<ApiResponse<Review>>(`/reviews/bookings/${bookingId}`, {
      rating,
      comment,
    });
    return data.data;
  },

  async getForBooking(bookingId: string) {
    try {
      const { data } = await apiClient.get<ApiResponse<Review>>(`/reviews/bookings/${bookingId}`);
      return data.data;
    } catch {
      return null;
    }
  },

  async listForWorker(workerId: string) {
    const { data } = await apiClient.get<ApiResponse<Review[]>>(`/reviews/workers/${workerId}`);
    return data.data;
  },
};
