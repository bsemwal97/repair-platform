import { apiClient, ApiResponse } from './client';
import { User } from '../types';
import { Product } from './marketplace';

export interface PlatformOverview {
  totalUsers: number;
  totalWorkers: number;
  verifiedWorkers: number;
  totalBookings: number;
  bookingsByStatus: { status: string; count: number }[];
  activeSosCount: number;
  pendingKycCount: number;
  totalActiveProducts: number;
}

export interface PendingKycDoc {
  id: string;
  userId: string;
  docType: string;
  last4: string | null;
  createdAt: string;
  user: { fullName: string; phone: string; role: string };
}

export interface EarningsReport {
  held: { totalINR: number; count: number };
  released: { totalINR: number; count: number };
  refunded: { totalINR: number; count: number };
  pending: { totalINR: number; count: number };
}

export interface CategoryReport {
  category: string;
  bookingCount: number;
  totalRevenueINR: number;
}

export interface AdminSosAlert {
  id: string;
  status: string;
  reason: string | null;
  escalationLevel: string;
  createdAt: string;
  booking: { id: string; category: string; addressText: string };
  triggeredByUser: { fullName: string; phone: string } | null;
}

export const adminApi = {
  async getOverview() {
    const { data } = await apiClient.get<ApiResponse<PlatformOverview>>('/admin/analytics/overview');
    return data.data;
  },

  async listUsers(params?: { role?: string; status?: string; search?: string }) {
    const { data } = await apiClient.get<ApiResponse<User[]>>('/admin/users', { params });
    return data.data;
  },

  async listPendingKyc() {
    const { data } = await apiClient.get<ApiResponse<PendingKycDoc[]>>('/admin/kyc/pending');
    return data.data;
  },

  async updateUserStatus(userId: string, status: string, reason?: string) {
    const { data } = await apiClient.patch<ApiResponse<User>>(`/admin/users/${userId}/status`, { status, reason });
    return data.data;
  },

  async getEarningsReport() {
    const { data } = await apiClient.get<ApiResponse<EarningsReport>>('/admin/reports/earnings');
    return data.data;
  },

  async getBookingsByCategoryReport() {
    const { data } = await apiClient.get<ApiResponse<CategoryReport[]>>('/admin/reports/bookings-by-category');
    return data.data;
  },

  async listActiveSosAlerts() {
    const { data } = await apiClient.get<ApiResponse<AdminSosAlert[]>>('/admin/safety/active-alerts');
    return data.data;
  },

  async moderateProduct(productId: string, status: 'ACTIVE' | 'OUT_OF_STOCK' | 'DELISTED', reason?: string) {
    const { data } = await apiClient.patch(`/admin/marketplace/products/${productId}/moderate`, { status, reason });
    return data.data;
  },

  async listAllProducts(status?: 'ACTIVE' | 'OUT_OF_STOCK' | 'DELISTED', search?: string) {
    const { data } = await apiClient.get<ApiResponse<Product[]>>('/admin/marketplace/products', {
      params: { status, search },
    });
    return data.data;
  },
};
