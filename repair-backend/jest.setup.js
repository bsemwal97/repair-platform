// Safe dummy values so src/config/env.ts's required-var checks don't throw
// when unit tests import modules that transitively load env.ts.
// These are never used to hit a real database or send real messages —
// only pure-logic modules (encryption, jwt signing) are under test.
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/test_db';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-not-for-production';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-not-for-production';
process.env.KYC_ENCRYPTION_KEY =
  process.env.KYC_ENCRYPTION_KEY || '98804dff898d9cd8205a6aa4feb6bbeebd86bd8e0d4f3f73797108ab9f8e248b';
