import { defineConfig } from 'vitest/config';
import { testServices } from './tests/services.js';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/global-setup.ts'],
    setupFiles: ['tests/setup.ts'],
    // Every file shares the same databases, so run them one at a time.
    fileParallelism: false,
    env: {
      ...testServices,
      NODE_ENV: 'test',
      BOT_TOKEN: '',
      JWT_SECRET: 'test-secret',
      TAP_MAX_PER_SEC: '15',
      TAP_BURST_SEC: '3',
    },
  },
});
