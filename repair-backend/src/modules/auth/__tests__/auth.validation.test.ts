import { registerSchema, loginSchema, refreshSchema } from '../auth.validation';

const validRegistration = {
  fullName: 'Bhaskar Semwal',
  phone: '9876543210',
  password: 'SecurePass123',
};

describe('registerSchema — Indian mobile number validation', () => {
  it('accepts valid 10-digit numbers starting with 6-9', () => {
    for (const prefix of ['6', '7', '8', '9']) {
      const phone = `${prefix}876543210`;
      expect(registerSchema.safeParse({ ...validRegistration, phone }).success).toBe(true);
    }
  });

  it('rejects numbers starting with 0-5 (not valid Indian mobile prefixes)', () => {
    for (const prefix of ['0', '1', '2', '3', '4', '5']) {
      const phone = `${prefix}876543210`;
      expect(registerSchema.safeParse({ ...validRegistration, phone }).success).toBe(false);
    }
  });

  it('rejects numbers shorter or longer than 10 digits', () => {
    expect(registerSchema.safeParse({ ...validRegistration, phone: '987654321' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...validRegistration, phone: '98765432100' }).success).toBe(false);
  });

  it('rejects numbers with non-digit characters', () => {
    expect(registerSchema.safeParse({ ...validRegistration, phone: '98765-4321' }).success).toBe(false);
  });
});

describe('registerSchema — other fields', () => {
  it('defaults role to CUSTOMER when omitted', () => {
    const result = registerSchema.safeParse(validRegistration);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.role).toBe('CUSTOMER');
  });

  it('rejects a password shorter than 8 characters', () => {
    expect(registerSchema.safeParse({ ...validRegistration, password: 'short1' }).success).toBe(false);
  });

  it('rejects ADMIN as a self-registerable role (not in the enum)', () => {
    expect(registerSchema.safeParse({ ...validRegistration, role: 'ADMIN' }).success).toBe(false);
  });

  it('accepts a valid optional email', () => {
    expect(
      registerSchema.safeParse({ ...validRegistration, email: 'bhaskar@example.com' }).success
    ).toBe(true);
  });

  it('rejects a malformed email if provided', () => {
    expect(registerSchema.safeParse({ ...validRegistration, email: 'not-an-email' }).success).toBe(false);
  });

  it('rejects a fullName shorter than 2 characters', () => {
    expect(registerSchema.safeParse({ ...validRegistration, fullName: 'B' }).success).toBe(false);
  });
});

describe('loginSchema', () => {
  it('accepts a valid phone + non-empty password', () => {
    expect(loginSchema.safeParse({ phone: '9876543210', password: 'x' }).success).toBe(true);
  });

  it('rejects an empty password', () => {
    expect(loginSchema.safeParse({ phone: '9876543210', password: '' }).success).toBe(false);
  });
});

describe('refreshSchema', () => {
  it('rejects an empty refresh token', () => {
    expect(refreshSchema.safeParse({ refreshToken: '' }).success).toBe(false);
  });

  it('accepts a non-empty refresh token string', () => {
    expect(refreshSchema.safeParse({ refreshToken: 'some.jwt.token' }).success).toBe(true);
  });
});
