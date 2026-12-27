import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    fsModuleCache: true,
    setupFiles: process.env.SOAK_TASK ? ['../../scripts/soak/task-setup.mjs'] : [],
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
