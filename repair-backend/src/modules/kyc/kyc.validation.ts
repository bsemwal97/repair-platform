import { z } from 'zod';

export const submitKycSchema = z.object({
  docType: z.enum([
    'AADHAAR',
    'PAN',
    'TRADE_CERTIFICATE',
    'POLICE_VERIFICATION',
    'ADDRESS_PROOF',
  ]),
  value: z.string().min(4, 'Document value looks too short'),
  fileUrl: z.string().url().optional(),
});

export const reviewKycSchema = z.object({
  status: z.enum(['VERIFIED', 'REJECTED']),
  rejectionReason: z.string().optional(),
});
