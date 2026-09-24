import { Request, Response, NextFunction } from 'express';
import { chatService } from './chat.service';
import { ApiError } from '../../utils/ApiError';

export class ChatController {
  async sendMessage(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { type, content } = req.body;
      const message = await chatService.sendMessage(req.params.bookingId, req.user.id, type, content);
      res.status(201).json({ success: true, data: message });
    } catch (err) {
      next(err);
    }
  }

  async listMessages(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const messages = await chatService.listMessages(req.params.bookingId, req.user.id);
      res.status(200).json({ success: true, data: messages });
    } catch (err) {
      next(err);
    }
  }

  async markRead(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const result = await chatService.markThreadRead(req.params.bookingId, req.user.id);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
}

export const chatController = new ChatController();
