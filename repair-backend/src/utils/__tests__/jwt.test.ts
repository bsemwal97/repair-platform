import { signAccessToken, verifyAccessToken, signRefreshToken, verifyRefreshToken } from '../jwt';

describe('Access tokens', () => {
  const payload = { sub: 'user-123', role: 'CUSTOMER' as const, phone: '9876543210' };

  it('signs and verifies a round trip correctly', () => {
    const token = signAccessToken(payload);
    const decoded = verifyAccessToken(token);
    expect(decoded.sub).toBe(payload.sub);
    expect(decoded.role).toBe(payload.role);
    expect(decoded.phone).toBe(payload.phone);
  });

  it('produces a well-formed JWT (three dot-separated segments)', () => {
    const token = signAccessToken(payload);
    expect(token.split('.')).toHaveLength(3);
  });

  it('throws when verifying a tampered token', () => {
    const token = signAccessToken(payload);
    const tampered = token.slice(0, -2) + 'xx';
    expect(() => verifyAccessToken(tampered)).toThrow();
  });

  it('throws when verifying garbage input', () => {
    expect(() => verifyAccessToken('not-a-real-token')).toThrow();
  });
});

describe('Refresh tokens', () => {
  it('signs and verifies a round trip correctly', () => {
    const token = signRefreshToken('user-456');
    const decoded = verifyRefreshToken(token);
    expect(decoded.sub).toBe('user-456');
  });

  it('throws when verifying a tampered token', () => {
    const token = signRefreshToken('user-456');
    const tampered = token.slice(0, -2) + 'xx';
    expect(() => verifyRefreshToken(tampered)).toThrow();
  });
});
