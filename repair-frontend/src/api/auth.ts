import { apiClient, ApiResponse, setTokens, clearTokens } from './client';
import { Role } from '../types';

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
}

export interface RegisterInput {
  fullName: string;
  phone: string;
  email?: string;
  password: string;
  role: Role;
}

export interface LoginInput {
  phone: string;
  password: string;
}

export const authApi = {
  async register(input: RegisterInput) {
    const { data } = await apiClient.post<ApiResponse<AuthTokens>>('/auth/register', input);
    setTokens(data.data.accessToken, data.data.refreshToken);
    return data.data;
  },

  async login(input: LoginInput) {
    const { data } = await apiClient.post<ApiResponse<AuthTokens>>('/auth/login', input);
    setTokens(data.data.accessToken, data.data.refreshToken);
    return data.data;
  },

  async logout() {
    const refreshToken = localStorage.getItem('repair_refresh_token');
    if (refreshToken) {
      await apiClient.post('/auth/logout', { refreshToken }).catch(() => undefined);
    }
    clearTokens();
  },

  async me() {
    const { data } = await apiClient.get<ApiResponse<{ id: string; role: Role; phone: string }>>('/auth/me');
    return data.data;
  },
};
