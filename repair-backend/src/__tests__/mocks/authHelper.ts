import { signAccessToken } from '../../utils/jwt';

/** Signs a real access token for integration tests — same code path production tokens use. */
export function makeAccessToken(overrides: { sub?: string; role?: string; phone?: string } = {}): string {
  return signAccessToken({
    sub: overrides.sub ?? 'user-1',
    role: overrides.role ?? 'CUSTOMER',
    phone: overrides.phone ?? '9876543210',
  });
}
