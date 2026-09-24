import { Request, Response, NextFunction } from 'express';
import { notificationService } from './notification.service';
import { ApiError } from '../../utils/ApiError';

export class NotificationController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const unreadOnly = req.query.unread === 'true';
      const notifications = await notificationService.listForUser(req.user.id, unreadOnly);
      res.status(200).json({ success: true, data: notifications });
    } catch (err) {
      next(err);
    }
  }

  async unreadCount(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const count = await notificationService.unreadCount(req.user.id);
      res.status(200).json({ success: true, data: { count } });
    } catch (err) {
      next(err);
    }
  }

  async markRead(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const notification = await notificationService.markRead(req.user.id, req.params.id);
      if (!notification) throw ApiError.notFound('Notification not found');
      res.status(200).json({ success: true, data: notification });
    } catch (err) {
      next(err);
    }
  }

  async markAllRead(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      await notificationService.markAllRead(req.user.id);
      res.status(200).json({ success: true, message: 'All notifications marked as read' });
    } catch (err) {
      next(err);
    }
  }
}

export const notificationController = new NotificationController();
