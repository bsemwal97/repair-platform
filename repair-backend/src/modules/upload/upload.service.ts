import { prisma } from '../../config/database';
import { getStorageProvider } from '../../utils/storageProvider';
import { ApiError } from '../../utils/ApiError';

const storage = getStorageProvider();

export class UploadService {
  async upload(userId: string, category: string, file: Express.Multer.File) {
    if (!file) throw ApiError.badRequest('No file provided');

    const folder = category.toLowerCase();
    const result = await storage.upload(file.buffer, file.originalname, file.mimetype, folder);

    const record = await prisma.uploadedFile.create({
      data: {
        userId,
        category,
        provider: result.provider,
        url: result.url,
        publicId: result.publicId,
        mimeType: file.mimetype,
        sizeBytes: file.size,
      },
    });

    return record;
  }

  async listForUser(userId: string, category?: string) {
    return prisma.uploadedFile.findMany({
      where: { userId, ...(category ? { category } : {}) },
      orderBy: { createdAt: 'desc' },
    });
  }

  async remove(userId: string, fileId: string) {
    const file = await prisma.uploadedFile.findFirst({ where: { id: fileId, userId } });
    if (!file) throw ApiError.notFound('File not found');

    if (file.publicId) {
      await storage.delete(file.publicId);
    }
    await prisma.uploadedFile.delete({ where: { id: fileId } });
  }
}

export const uploadService = new UploadService();
