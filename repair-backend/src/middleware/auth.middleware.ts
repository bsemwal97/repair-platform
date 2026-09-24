import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/jwt';
import { ApiError } from '../utils/ApiError';
import { Role } from '@prisma/client';

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw ApiError.unauthorized('Missing or malformed Authorization header');
    }

    const token = header.split(' ')[1];
    const payload = verifyAccessToken(token);

    // Cast is safe: this token was signed by signAccessToken() with a real
    // Role value (see auth.service.ts) — the string type on the payload
    // itself only exists to keep utils/jwt.ts decoupled from @prisma/client.
    req.user = { id: payload.sub, role: payload.role as Role, phone: payload.phone };
    next();
  } catch (err) {
    next(ApiError.unauthorized('Invalid or expired access token'));
  }
}
