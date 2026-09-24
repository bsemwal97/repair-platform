import { env } from '../../config/env';
import { logger } from '../logger';

jest.mock('../logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

const mockS3Send = jest.fn().mockResolvedValue({});
jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: jest.fn().mockImplementation(() => ({ send: mockS3Send })),
  PutObjectCommand: jest.fn().mockImplementation((input) => ({ input })),
  DeleteObjectCommand: jest.fn().mockImplementation((input) => ({ input })),
}));

const mockUploadStream = jest.fn();
const mockDestroy = jest.fn().mockResolvedValue({ result: 'ok' });
jest.mock(
  'cloudinary',
  () => ({
    v2: {
      config: jest.fn(),
      uploader: {
        upload_stream: (...args: unknown[]) => mockUploadStream(...args),
        destroy: (...args: unknown[]) => mockDestroy(...args),
      },
    },
  }),
  { virtual: true }
);

// Imported after mocks so the module picks up the mocked SDKs.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { getStorageProvider } = require('../storageProvider');

describe('storageProvider', () => {
  const originalStorageProvider = env.STORAGE_PROVIDER;

  afterEach(() => {
    jest.clearAllMocks();
    (env as unknown as { STORAGE_PROVIDER: string }).STORAGE_PROVIDER = originalStorageProvider;
  });

  describe('getStorageProvider routing', () => {
    it('returns the S3 provider by default', () => {
      (env as unknown as { STORAGE_PROVIDER: string }).STORAGE_PROVIDER = 's3';
      const provider = getStorageProvider();
      expect(provider).toBeDefined();
      expect(logger.debug).toHaveBeenCalledWith(expect.stringContaining('S3'));
    });

    it('returns the Cloudinary provider when configured', () => {
      (env as unknown as { STORAGE_PROVIDER: string }).STORAGE_PROVIDER = 'cloudinary';
      const provider = getStorageProvider();
      expect(provider).toBeDefined();
      expect(logger.debug).toHaveBeenCalledWith(expect.stringContaining('Cloudinary'));
    });
  });

  describe('S3StorageProvider', () => {
    beforeEach(() => {
      (env as unknown as { STORAGE_PROVIDER: string }).STORAGE_PROVIDER = 's3';
    });

    it('uploads and returns a constructed S3 URL with the folder-prefixed key', async () => {
      const provider = getStorageProvider();
      const result = await provider.upload(Buffer.from('test'), 'photo.jpg', 'image/jpeg', 'portfolio_image');

      expect(result.provider).toBe('s3');
      expect(result.publicId).toContain('portfolio_image/');
      expect(result.publicId).toContain('photo.jpg');
      expect(result.url).toContain('.s3.');
      expect(mockS3Send).toHaveBeenCalledTimes(1);
    });

    it('deletes an object by its key', async () => {
      const provider = getStorageProvider();
      await provider.delete('portfolio_image/123-photo.jpg');
      expect(mockS3Send).toHaveBeenCalledTimes(1);
    });
  });

  describe('CloudinaryStorageProvider', () => {
    beforeEach(() => {
      (env as unknown as { STORAGE_PROVIDER: string }).STORAGE_PROVIDER = 'cloudinary';
    });

    it('uploads via the upload_stream callback and resolves with the secure URL', async () => {
      mockUploadStream.mockImplementation((_opts, callback) => {
        callback(undefined, { secure_url: 'https://res.cloudinary.com/demo/photo.jpg', public_id: 'repair/photo' });
        return { end: jest.fn() };
      });

      const provider = getStorageProvider();
      const result = await provider.upload(Buffer.from('test'), 'photo.jpg', 'image/jpeg', 'portfolio_image');

      expect(result.provider).toBe('cloudinary');
      expect(result.url).toBe('https://res.cloudinary.com/demo/photo.jpg');
      expect(result.publicId).toBe('repair/photo');
    });

    it('rejects when the Cloudinary callback returns an error', async () => {
      mockUploadStream.mockImplementation((_opts, callback) => {
        callback(new Error('Cloudinary quota exceeded'), undefined);
        return { end: jest.fn() };
      });

      const provider = getStorageProvider();
      await expect(provider.upload(Buffer.from('test'), 'photo.jpg', 'image/jpeg', 'kyc_scan')).rejects.toThrow(
        'Cloudinary quota exceeded'
      );
    });

    it('deletes by public_id', async () => {
      const provider = getStorageProvider();
      await provider.delete('repair/photo');
      expect(mockDestroy).toHaveBeenCalledWith('repair/photo');
    });
  });
});
