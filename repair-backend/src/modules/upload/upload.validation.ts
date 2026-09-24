import { z } from 'zod';

export const uploadCategorySchema = z.object({
  category: z.enum([
    'PORTFOLIO_IMAGE',
    'PORTFOLIO_VIDEO',
    'CERTIFICATE',
    'KYC_SCAN',
    'PROFILE_PHOTO',
    'CHAT_MEDIA',
    'VOICE_BOOKING',
  ]),
});
