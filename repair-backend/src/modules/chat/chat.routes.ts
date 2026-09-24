import { Router } from 'express';
import { chatController } from './chat.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { sendMessageSchema } from './chat.validation';

const router = Router();

router.post(
  '/bookings/:bookingId/messages',
  authenticate,
  validate(sendMessageSchema),
  chatController.sendMessage
);
router.get('/bookings/:bookingId/messages', authenticate, chatController.listMessages);
router.patch('/bookings/:bookingId/read', authenticate, chatController.markRead);

export default router;
