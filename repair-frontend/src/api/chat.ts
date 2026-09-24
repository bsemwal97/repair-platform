import { apiClient, ApiResponse } from './client';
import { ChatMessage } from '../types';

export const chatApi = {
  async listMessages(bookingId: string) {
    const { data } = await apiClient.get<ApiResponse<ChatMessage[]>>(`/chat/bookings/${bookingId}/messages`);
    return data.data;
  },

  async sendMessage(bookingId: string, content: string, type: ChatMessage['type'] = 'TEXT') {
    const { data } = await apiClient.post<ApiResponse<ChatMessage>>(`/chat/bookings/${bookingId}/messages`, {
      type,
      content,
    });
    return data.data;
  },

  async markRead(bookingId: string) {
    await apiClient.patch(`/chat/bookings/${bookingId}/read`);
  },
};
