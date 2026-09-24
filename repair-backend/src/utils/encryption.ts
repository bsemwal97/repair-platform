import crypto from 'crypto';
import { env } from '../config/env';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // recommended for GCM

/**
 * KYC_ENCRYPTION_KEY must be a 64-char hex string (32 bytes) set in .env.
 * Generate one with: openssl rand -hex 32
 */
function getKey(): Buffer {
  const key = Buffer.from(env.KYC_ENCRYPTION_KEY, 'hex');
  if (key.length !== 32) {
    throw new Error('KYC_ENCRYPTION_KEY must decode to exactly 32 bytes (64 hex chars)');
  }
  return key;
}

export interface EncryptedPayload {
  encryptedValue: string; // base64 ciphertext
  iv: string; // base64
  authTag: string; // base64
}

/**
 * Encrypts sensitive KYC identifiers (Aadhaar, PAN, etc.) using AES-256-GCM.
 * Never store the raw value — only the output of this function.
 */
export function encryptKycValue(plainText: string): EncryptedPayload {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);

  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    encryptedValue: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

/**
 * Decrypts a KYC value. Only ever call this server-side, for authorized
 * admin verification flows — never return decrypted values to the client
 * except the masked `last4` field.
 */
export function decryptKycValue(payload: EncryptedPayload): string {
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    getKey(),
    Buffer.from(payload.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(payload.authTag, 'base64'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.encryptedValue, 'base64')),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}

/** Returns last 4 characters for safe masked display (e.g. "XXXX-XXXX-1234"). */
export function maskLast4(value: string): string {
  return value.slice(-4);
}
