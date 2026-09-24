import { Router } from 'express';
import { uploadController } from './upload.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { uploadMiddleware } from '../../middleware/upload.middleware';
import { validate } from '../../middleware/validate.middleware';
import { uploadCategorySchema } from './upload.validation';

const router = Router();

router.post(
  '/',
  authenticate,
  uploadMiddleware.single('file'),
  validate(uploadCategorySchema),
  uploadController.upload
);
router.get('/', authenticate, uploadController.listMine);
router.delete('/:id', authenticate, uploadController.remove);

export default router;
