import { z } from 'zod';

export const sendMessageSchema = z.object({
  type: z.enum(['TEXT', 'IMAGE', 'VIDEO', 'VOICE_NOTE', 'PDF', 'LOCATION']).default('TEXT'),
  content: z.string().min(1).max(4000),
});
