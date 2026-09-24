import { generateSixDigitCode, hashCode, compareCode } from '../otpCode';

describe('generateSixDigitCode', () => {
  it('always returns exactly 6 digits', () => {
    for (let i = 0; i < 50; i++) {
      const code = generateSixDigitCode();
      expect(code).toMatch(/^\d{6}$/);
    }
  });

  it('zero-pads small numbers correctly', () => {
    // Statistically likely to hit a low value across enough runs;
    // directly verify the padding behavior is possible for 000000-099999 range.
    const codes = Array.from({ length: 500 }, () => generateSixDigitCode());
    expect(codes.every((c) => c.length === 6)).toBe(true);
  });

  it('produces varied output across many calls (not a constant)', () => {
    const codes = new Set(Array.from({ length: 20 }, () => generateSixDigitCode()));
    expect(codes.size).toBeGreaterThan(1);
  });
});

describe('hashCode / compareCode', () => {
  it('a hashed code correctly verifies against its original', async () => {
    const code = '123456';
    const hash = await hashCode(code);
    await expect(compareCode(code, hash)).resolves.toBe(true);
  });

  it('rejects an incorrect code against a hash', async () => {
    const hash = await hashCode('123456');
    await expect(compareCode('654321', hash)).resolves.toBe(false);
  });

  it('never stores the code in plain text in the hash output', async () => {
    const code = '123456';
    const hash = await hashCode(code);
    expect(hash).not.toContain(code);
  });

  it('produces a different hash each time (bcrypt salting)', async () => {
    const code = '123456';
    const hash1 = await hashCode(code);
    const hash2 = await hashCode(code);
    expect(hash1).not.toBe(hash2);
  });
});
