import { apiClient, ApiResponse } from './client';
import { User, WorkerProfile } from '../types';

export const userApi = {
  async getMe() {
    const { data } = await apiClient.get<ApiResponse<User & { workerProfile?: WorkerProfile }>>('/users/me');
    return data.data;
  },

  async updateMe(input: { fullName?: string; email?: string }) {
    const { data } = await apiClient.patch<ApiResponse<User>>('/users/me', input);
    return data.data;
  },
};
