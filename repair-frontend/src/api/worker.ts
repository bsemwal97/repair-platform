import { apiClient, ApiResponse } from './client';
import { WorkerProfile } from '../types';

export interface UpdateWorkerProfileInput {
  categories?: string[];
  skills?: string[];
  bio?: string;
  hourlyRate?: number;
  dailyRate?: number;
  serviceRadiusKm?: number;
  baseLatitude?: number;
  baseLongitude?: number;
  isAvailable?: boolean;
  emergencyAvailable?: boolean;
}

export const workerApi = {
  async getMyProfile() {
    const { data } = await apiClient.get<ApiResponse<WorkerProfile>>('/workers/me');
    return data.data;
  },

  async updateMyProfile(input: UpdateWorkerProfileInput) {
    const { data } = await apiClient.patch<ApiResponse<WorkerProfile>>('/workers/me', input);
    return data.data;
  },

  async search(category?: string) {
    const { data } = await apiClient.get<ApiResponse<WorkerProfile[]>>('/workers/search', {
      params: category ? { category } : undefined,
    });
    return data.data;
  },

  async addPortfolioItem(type: 'IMAGE' | 'VIDEO' | 'CERTIFICATE', url: string) {
    const { data } = await apiClient.post<ApiResponse<WorkerProfile>>('/workers/me/portfolio', { type, url });
    return data.data;
  },
};
