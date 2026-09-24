import { apiClient, ApiResponse } from './client';

export interface UploadedFile {
  id: string;
  category: string;
  url: string;
  mimeType: string;
  createdAt: string;
}

export type UploadCategory =
  | 'PORTFOLIO_IMAGE'
  | 'PORTFOLIO_VIDEO'
  | 'CERTIFICATE'
  | 'KYC_SCAN'
  | 'PROFILE_PHOTO'
  | 'CHAT_MEDIA'
  | 'VOICE_BOOKING';

export const uploadApi = {
  async upload(file: File, category: UploadCategory, onProgress?: (pct: number) => void) {
    const form = new FormData();
    form.append('file', file);
    form.append('category', category);

    const { data } = await apiClient.post<ApiResponse<UploadedFile>>('/uploads', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) onProgress(Math.round((evt.loaded / evt.total) * 100));
      },
    });
    return data.data;
  },

  async listMine(category?: UploadCategory) {
    const { data } = await apiClient.get<ApiResponse<UploadedFile[]>>('/uploads', {
      params: category ? { category } : undefined,
    });
    return data.data;
  },
};
