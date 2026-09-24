import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';

import { env } from './config/env';
import { globalRateLimiter } from './middleware/rateLimiter';
import { notFoundHandler, errorHandler } from './middleware/error.middleware';

import authRoutes from './modules/auth/auth.routes';
import userRoutes from './modules/user/user.routes';
import kycRoutes from './modules/kyc/kyc.routes';
import otpRoutes from './modules/otp/otp.routes';
import uploadRoutes from './modules/upload/upload.routes';
import workerRoutes from './modules/worker/worker.routes';
import bookingRoutes from './modules/booking/booking.routes';
import paymentRoutes from './modules/payment/payment.routes';
import trackingRoutes from './modules/tracking/tracking.routes';
import safetyRoutes from './modules/safety/safety.routes';
import aiRoutes from './modules/ai/ai.routes';
import marketplaceRoutes from './modules/marketplace/marketplace.routes';
import chatRoutes from './modules/chat/chat.routes';
import notificationRoutes from './modules/notification/notification.routes';
import adminRoutes from './modules/admin/admin.routes';
import contractorRoutes from './modules/contractor/contractor.routes';
import reviewRoutes from './modules/review/review.routes';

export function createApp(): Application {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '10kb' }));
  app.use(express.urlencoded({ extended: true, limit: '10kb' }));
  app.use(cookieParser());
  app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  app.use(globalRateLimiter);

  app.get('/health', (_req, res) => {
    res.status(200).json({ success: true, message: 'Repair backend is running', env: env.NODE_ENV });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/users', userRoutes);
  app.use('/api/v1/kyc', kycRoutes);
  app.use('/api/v1/otp', otpRoutes);
  app.use('/api/v1/uploads', uploadRoutes);
  app.use('/api/v1/workers', workerRoutes);
  app.use('/api/v1/bookings', bookingRoutes);
  app.use('/api/v1/payments', paymentRoutes);
  app.use('/api/v1/tracking', trackingRoutes);
  app.use('/api/v1/safety', safetyRoutes);
  app.use('/api/v1/ai', aiRoutes);
  app.use('/api/v1/marketplace', marketplaceRoutes);
  app.use('/api/v1/chat', chatRoutes);
  app.use('/api/v1/notifications', notificationRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/contractor', contractorRoutes);
  app.use('/api/v1/reviews', reviewRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
