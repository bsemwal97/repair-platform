import { apiClient, ApiResponse } from './client';

export interface LiveStatus {
  bookingId: string;
  status: string;
  liveLocation: { latitude: number; longitude: number } | null;
  lastPingAt: string | null;
  elapsedMinutes: number;
  distanceCoveredKm: number;
  totalBreakSeconds: number;
  completionPercentage: number | null;
  arrivalAt: string | null;
  jobStartAt: string | null;
  finishAt: string | null;
}

export interface LocationPing {
  id: string;
  latitude: number;
  longitude: number;
  recordedAt: string;
}

export const trackingApi = {
  async giveConsent(bookingId: string, estimatedDurationMin?: number) {
    const { data } = await apiClient.post(`/tracking/bookings/${bookingId}/consent`, { estimatedDurationMin });
    return data.data;
  },

  async ping(bookingId: string, latitude: number, longitude: number, accuracyM?: number) {
    const { data } = await apiClient.post(`/tracking/bookings/${bookingId}/ping`, { latitude, longitude, accuracyM });
    return data.data;
  },

  async getLiveStatus(bookingId: string) {
    const { data } = await apiClient.get<ApiResponse<LiveStatus>>(`/tracking/bookings/${bookingId}/live`);
    return data.data;
  },

  async getRouteHistory(bookingId: string) {
    const { data } = await apiClient.get<ApiResponse<LocationPing[]>>(`/tracking/bookings/${bookingId}/route`);
    return data.data;
  },
};
