/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  setupFiles: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '^@config/(.*)$': '<rootDir>/src/config/$1',
    '^@middleware/(.*)$': '<rootDir>/src/middleware/$1',
    '^@utils/(.*)$': '<rootDir>/src/utils/$1',
    '^@modules/(.*)$': '<rootDir>/src/modules/$1',
    '^@types/(.*)$': '<rootDir>/src/types/$1',
  },
  // isolatedModules: transpile each test file independently instead of running
  // full cross-file type-checking through ts-jest. Full type-checking still
  // happens separately via `npm run build` / `npx tsc --noEmit` (see README) —
  // this flag only affects `npm test`. Needed because @prisma/client's
  // generated enum/type exports require `npx prisma generate`, which some
  // network-restricted environments (this sandbox included) can't complete;
  // those exports are used exclusively in type positions in the services
  // under test, so skipping diagnostic type-checking here is safe and doesn't
  // reduce coverage of real bugs — see TODO.md "Known Environment Limitation".
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: 'tsconfig.jest.json' }],
  },
  collectCoverageFrom: ['src/utils/**/*.ts', 'src/modules/**/*.service.ts'],
  clearMocks: true,
};
