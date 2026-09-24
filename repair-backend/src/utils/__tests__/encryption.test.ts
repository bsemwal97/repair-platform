import { encryptKycValue, decryptKycValue, maskLast4 } from '../encryption';

describe('encryptKycValue / decryptKycValue', () => {
  it('round-trips a value correctly', () => {
    const original = '123456789012'; // sample Aadhaar-shaped value
    const encrypted = encryptKycValue(original);
    const decrypted = decryptKycValue(encrypted);
    expect(decrypted).toBe(original);
  });

  it('never stores the plaintext value in the ciphertext output', () => {
    const original = '123456789012';
    const encrypted = encryptKycValue(original);
    expect(encrypted.encryptedValue).not.toContain(original);
  });

  it('produces different ciphertext for the same input on repeated calls (random IV)', () => {
    const a = encryptKycValue('123456789012');
    const b = encryptKycValue('123456789012');
    expect(a.encryptedValue).not.toBe(b.encryptedValue);
    expect(a.iv).not.toBe(b.iv);
  });

  it('returns base64-encoded fields', () => {
    const encrypted = encryptKycValue('ABCDE1234F'); // sample PAN-shaped value
    const base64Pattern = /^[A-Za-z0-9+/]+=*$/;
    expect(encrypted.encryptedValue).toMatch(base64Pattern);
    expect(encrypted.iv).toMatch(base64Pattern);
    expect(encrypted.authTag).toMatch(base64Pattern);
  });

  it('fails to decrypt if the auth tag has been tampered with (integrity check)', () => {
    const encrypted = encryptKycValue('123456789012');
    const tampered = { ...encrypted, authTag: Buffer.from('0000000000000000', 'hex').toString('base64') };
    expect(() => decryptKycValue(tampered)).toThrow();
  });

  it('fails to decrypt if the ciphertext has been tampered with', () => {
    const encrypted = encryptKycValue('123456789012');
    const tamperedBuffer = Buffer.from(encrypted.encryptedValue, 'base64');
    tamperedBuffer[0] = tamperedBuffer[0] ^ 0xff; // flip bits in the first byte
    const tampered = { ...encrypted, encryptedValue: tamperedBuffer.toString('base64') };
    expect(() => decryptKycValue(tampered)).toThrow();
  });
});

describe('maskLast4', () => {
  it('returns the last 4 characters', () => {
    expect(maskLast4('123456789012')).toBe('9012');
  });

  it('handles short strings without throwing', () => {
    expect(maskLast4('12')).toBe('12');
  });
});
