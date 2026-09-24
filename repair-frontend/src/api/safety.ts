import { apiClient, ApiResponse } from './client';
import { SosAlert } from '../types';

export interface TrustedContact {
  id: string;
  name: string;
  phone: string;
  relation?: string | null;
}

export const safetyApi = {
  async triggerSos(bookingId: string, reason?: string, latitude?: number, longitude?: number) {
    const { data } = await apiClient.post<ApiResponse<SosAlert>>(`/safety/bookings/${bookingId}/sos`, {
      reason,
      latitude,
      longitude,
    });
    return data.data;
  },

  async listForBooking(bookingId: string) {
    const { data } = await apiClient.get<ApiResponse<SosAlert[]>>(`/safety/bookings/${bookingId}/sos`);
    return data.data;
  },

  async resolve(alertId: string, status: 'RESOLVED' | 'FALSE_ALARM') {
    const { data } = await apiClient.patch<ApiResponse<SosAlert>>(`/safety/sos/${alertId}/resolve`, { status });
    return data.data;
  },

  async checkIn(bookingId: string, ok: boolean) {
    const { data } = await apiClient.post(`/safety/bookings/${bookingId}/check-in`, { ok });
    return data.data;
  },

  async listTrustedContacts() {
    const { data } = await apiClient.get<ApiResponse<TrustedContact[]>>('/safety/trusted-contacts');
    return data.data;
  },

  async addTrustedContact(name: string, phone: string, relation?: string) {
    const { data } = await apiClient.post<ApiResponse<TrustedContact>>('/safety/trusted-contacts', {
      name,
      phone,
      relation,
    });
    return data.data;
  },

  async removeTrustedContact(id: string) {
    await apiClient.delete(`/safety/trusted-contacts/${id}`);
  },
};
