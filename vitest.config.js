import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.js', 'tests/**/*.test.js'],
    exclude: ['node_modules', 'dist', 'playwright-test'],
    coverage: {
      provider: 'v8',
      reporter: 'text',
      include: ['src/**/*.js'],
      exclude: ['src/main.js', 'src/**/*.d.ts'],
    },
  },
});
