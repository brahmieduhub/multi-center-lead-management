// Jest configuration using ts-jest
/** @type {import('jest').Config} */
module.exports = {
  // Resolve '@/...' imports to the project root
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
  preset: 'ts-jest',
  testEnvironment: 'node',
  transform: {
    '^.+\\.(ts|tsx)$': 'ts-jest',
  },
  testMatch: ['**/__tests__/**/*.test.ts', '**/?(*.)+(spec|test).ts'],
  // Do not ignore any node_modules that might contain TS (optional)
  transformIgnorePatterns: [],
  verbose: true,
};
