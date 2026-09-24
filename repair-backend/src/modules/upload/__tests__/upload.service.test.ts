jest.mock('../../../config/database', () => ({
  prisma: {
    uploadedFile: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      delete: jest.fn(),
    },
  },
}));

const mockStorage = {
  upload: jest.fn(),
  delete: jest.fn(),
};
jest.mock('../../../utils/storageProvider', () => ({
  getStorageProvider: () => mockStorage,
}));

import { prisma } from '../../../config/database';
import { uploadService } from '../upload.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;

const fakeFile = (overrides: Partial<Express.Multer.File> = {}): Express.Multer.File =>
  ({
    buffer: Buffer.from('fake'),
    originalname: 'photo.jpg',
    mimetype: 'image/jpeg',
    size: 1024,
    ...overrides,
  }) as Express.Multer.File;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('UploadService.upload', () => {
  it('rejects when no file is provided', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await expect(uploadService.upload('user-1', 'PORTFOLIO_IMAGE', undefined as any)).rejects.toThrow(
      /no file provided/i
    );
  });

  it('lowercases the category to build the storage folder', async () => {
    mockStorage.upload.mockResolvedValue({ provider: 's3', url: 'https://cdn/x.jpg', publicId: 'key-1' });
    mockPrisma.uploadedFile.create.mockResolvedValue({ id: 'file-1' });

    await uploadService.upload('user-1', 'PORTFOLIO_IMAGE', fakeFile());

    expect(mockStorage.upload).toHaveBeenCalledWith(expect.any(Buffer), 'photo.jpg', 'image/jpeg', 'portfolio_image');
  });

  it('persists the DB record with the storage provider result and file metadata', async () => {
    mockStorage.upload.mockResolvedValue({ provider: 'cloudinary', url: 'https://cdn/y.jpg', publicId: 'pub-1' });
    mockPrisma.uploadedFile.create.mockResolvedValue({ id: 'file-2' });

    await uploadService.upload('user-1', 'KYC_SCAN', fakeFile({ size: 2048 }));

    expect(mockPrisma.uploadedFile.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        category: 'KYC_SCAN',
        provider: 'cloudinary',
        url: 'https://cdn/y.jpg',
        publicId: 'pub-1',
        mimeType: 'image/jpeg',
        sizeBytes: 2048,
      },
    });
  });
});

describe('UploadService.remove', () => {
  it('throws 404 when the file does not belong to the requesting user (IDOR check)', async () => {
    mockPrisma.uploadedFile.findFirst.mockResolvedValue(null);

    await expect(uploadService.remove('user-1', 'someone-elses-file')).rejects.toThrow(/not found/i);
    expect(mockStorage.delete).not.toHaveBeenCalled();
  });

  it('deletes from the storage provider AND the DB when the file has a publicId', async () => {
    mockPrisma.uploadedFile.findFirst.mockResolvedValue({ id: 'file-1', userId: 'user-1', publicId: 'key-1' });

    await uploadService.remove('user-1', 'file-1');

    expect(mockStorage.delete).toHaveBeenCalledWith('key-1');
    expect(mockPrisma.uploadedFile.delete).toHaveBeenCalledWith({ where: { id: 'file-1' } });
  });

  it('skips the storage provider delete call when there is no publicId', async () => {
    mockPrisma.uploadedFile.findFirst.mockResolvedValue({ id: 'file-1', userId: 'user-1', publicId: null });

    await uploadService.remove('user-1', 'file-1');

    expect(mockStorage.delete).not.toHaveBeenCalled();
    expect(mockPrisma.uploadedFile.delete).toHaveBeenCalled();
  });
});

describe('UploadService.listForUser', () => {
  it('scopes results to the requesting user, optionally filtered by category', async () => {
    mockPrisma.uploadedFile.findMany.mockResolvedValue([]);

    await uploadService.listForUser('user-1', 'PORTFOLIO_IMAGE');

    expect(mockPrisma.uploadedFile.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1', category: 'PORTFOLIO_IMAGE' } })
    );
  });
});
