import { apiClient, ApiResponse } from './client';

export interface CostEstimate {
  minCost: number;
  maxCost: number;
  currency: string;
  reasoning: string;
  suggestedPricingType: string;
}

export interface ChatReply {
  reply: string;
}

export interface VoiceBookingDraft {
  category: string;
  description: string;
  type: 'INSTANT' | 'SCHEDULED' | 'EMERGENCY';
  pricingType: 'HOURLY' | 'DAILY' | 'PROJECT_BASED';
  confidence: number;
}

export const aiApi = {
  async estimateCost(input: { category: string; description: string; pricingType: string; city?: string }) {
    const { data } = await apiClient.post<ApiResponse<CostEstimate>>('/ai/estimate-cost', input);
    return data.data;
  },

  async chat(message: string, conversationHistory?: { role: 'user' | 'assistant'; content: string }[]) {
    const { data } = await apiClient.post<ApiResponse<ChatReply>>('/ai/chat', { message, conversationHistory });
    return data.data;
  },

  async voiceBooking(audioUrl: string) {
    const { data } = await apiClient.post<ApiResponse<VoiceBookingDraft>>('/ai/voice-booking', { audioUrl });
    return data.data;
  },
};
