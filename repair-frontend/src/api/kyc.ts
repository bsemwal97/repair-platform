import { apiClient, ApiResponse } from './client';

export interface KycDocument {
  id: string;
  docType: string;
  last4: string | null;
  status: 'NOT_SUBMITTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
  rejectionReason?: string | null;
  createdAt: string;
}

export const kycApi = {
  async submit(docType: string, value: string, fileUrl?: string) {
    const { data } = await apiClient.post<ApiResponse<KycDocument>>('/kyc', { docType, value, fileUrl });
    return data.data;
  },

  async listMine() {
    const { data } = await apiClient.get<ApiResponse<KycDocument[]>>('/kyc/me');
    return data.data;
  },
};
