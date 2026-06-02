import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: {
      DATABASE_URL: 'postgresql://test:test@localhost:5432/splitsync_test',
      JWT_SECRET: 'test-secret-do-not-use-in-prod',
      CLIENT_ORIGIN: 'http://localhost:5173',
      PORT: '4000',
    },
    include: ['src/**/*.test.ts'],
  },
});
