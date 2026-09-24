import dotenv from 'dotenv';
dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '5000', 10),

  DATABASE_URL: required('DATABASE_URL'),

  JWT_ACCESS_SECRET: required('JWT_ACCESS_SECRET'),
  JWT_REFRESH_SECRET: required('JWT_REFRESH_SECRET'),
  JWT_ACCESS_EXPIRY: process.env.JWT_ACCESS_EXPIRY || '15m',
  JWT_REFRESH_EXPIRY_DAYS: parseInt(process.env.JWT_REFRESH_EXPIRY_DAYS || '30', 10),

  KYC_ENCRYPTION_KEY: required('KYC_ENCRYPTION_KEY'), // 32-byte hex key for AES-256-GCM

  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:5173',

  RATE_LIMIT_WINDOW_MIN: parseInt(process.env.RATE_LIMIT_WINDOW_MIN || '15', 10),
  RATE_LIMIT_MAX: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),

  // File storage — set STORAGE_PROVIDER to 's3' or 'cloudinary'
  STORAGE_PROVIDER: (process.env.STORAGE_PROVIDER || 's3') as 's3' | 'cloudinary',

  AWS_REGION: process.env.AWS_REGION || 'ap-south-1',
  AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID || '',
  AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY || '',
  AWS_S3_BUCKET: process.env.AWS_S3_BUCKET || '',

  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || '',
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || '',
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || '',

  MAX_UPLOAD_SIZE_MB: parseInt(process.env.MAX_UPLOAD_SIZE_MB || '10', 10),

  // Payments
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || '',
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || '',
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || '',
  DEFAULT_CURRENCY: process.env.DEFAULT_CURRENCY || 'INR',

  // AI Assistant — set AI_PROVIDER to 'openai' or 'gemini'
  AI_PROVIDER: (process.env.AI_PROVIDER || 'openai') as 'openai' | 'gemini',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
  OPENAI_MODEL: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-1.5-flash',

  // Redis — used by BullMQ for the safety-check scheduler. Leave unreachable
  // in dev and the scheduler logs a warning and no-ops rather than crashing boot.
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
  SAFETY_CHECK_INTERVAL_MS: parseInt(process.env.SAFETY_CHECK_INTERVAL_MS || '300000', 10), // 5 min
  BOOKING_MATCH_RETRY_DELAY_MS: parseInt(process.env.BOOKING_MATCH_RETRY_DELAY_MS || '180000', 10), // 3 min
  BOOKING_MATCH_MAX_ATTEMPTS: parseInt(process.env.BOOKING_MATCH_MAX_ATTEMPTS || '3', 10),
};
