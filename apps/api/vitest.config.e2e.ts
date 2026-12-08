import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    setupFiles: ['test/setup/auth-environment.ts'],
    include: ['test/e2e/**/*.e2e-spec.ts'],
  },
});
