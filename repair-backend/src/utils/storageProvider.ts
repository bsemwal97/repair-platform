import { env } from '../config/env';
import { logger } from './logger';

export interface UploadResult {
  url: string;
  publicId?: string;
  provider: 's3' | 'cloudinary';
}

export interface StorageProvider {
  upload(buffer: Buffer, filename: string, mimeType: string, folder: string): Promise<UploadResult>;
  delete(publicIdOrUrl: string): Promise<void>;
}

/**
 * S3 implementation — uses @aws-sdk/client-s3.
 * Install: npm install @aws-sdk/client-s3
 */
class S3StorageProvider implements StorageProvider {
  async upload(buffer: Buffer, filename: string, mimeType: string, folder: string): Promise<UploadResult> {
    const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');

    const client = new S3Client({
      region: env.AWS_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
    });

    const key = `${folder}/${Date.now()}-${filename}`;

    await client.send(
      new PutObjectCommand({
        Bucket: env.AWS_S3_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
      })
    );

    const url = `https://${env.AWS_S3_BUCKET}.s3.${env.AWS_REGION}.amazonaws.com/${key}`;
    return { url, publicId: key, provider: 's3' };
  }

  async delete(key: string): Promise<void> {
    const { S3Client, DeleteObjectCommand } = await import('@aws-sdk/client-s3');
    const client = new S3Client({
      region: env.AWS_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
    });
    await client.send(new DeleteObjectCommand({ Bucket: env.AWS_S3_BUCKET, Key: key }));
  }
}

/**
 * Cloudinary implementation — uses the `cloudinary` npm package.
 * Install: npm install cloudinary
 */
class CloudinaryStorageProvider implements StorageProvider {
  private getClient() {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const cloudinary = require('cloudinary').v2;
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
    });
    return cloudinary;
  }

  async upload(buffer: Buffer, filename: string, _mimeType: string, folder: string): Promise<UploadResult> {
    const cloudinary = this.getClient();

    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: `repair/${folder}`, public_id: filename.replace(/\.[^/.]+$/, '') },
        (error: Error | undefined, result: { secure_url: string; public_id: string }) => {
          if (error || !result) return reject(error || new Error('Cloudinary upload failed'));
          resolve({ url: result.secure_url, publicId: result.public_id, provider: 'cloudinary' });
        }
      );
      stream.end(buffer);
    });
  }

  async delete(publicId: string): Promise<void> {
    const cloudinary = this.getClient();
    await cloudinary.uploader.destroy(publicId);
  }
}

export function getStorageProvider(): StorageProvider {
  if (env.STORAGE_PROVIDER === 'cloudinary') {
    logger.debug('Using Cloudinary storage provider');
    return new CloudinaryStorageProvider();
  }
  logger.debug('Using S3 storage provider');
  return new S3StorageProvider();
}
