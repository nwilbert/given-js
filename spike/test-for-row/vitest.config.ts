import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: ['cases/**/*.test.ts'],
    setupFiles: ['./setup.ts'],
    reporters: ['default', './reporter.ts'],
  },
});
