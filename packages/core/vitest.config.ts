import { defineConfig } from 'vitest/config';

// pnpm -r test runs from the package directory. Keep this entry independent
// of the root Storybook project while the root unit project also finds it.
export default defineConfig({
  test: {
    fsModuleCache: true,
    name: 'unit',
    setupFiles: process.env.SOAK_TASK ? ['../../scripts/soak/task-setup.mjs'] : [],
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
});
