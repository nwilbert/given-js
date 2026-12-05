import { defineConfig } from 'vitest/config';
import { given } from '../../../src/plugin.ts';

const conditions = ['@given-js/source'];

// Benchmarks make Vitest add a project of its own, which runs no tests.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [given()],
  resolve: { conditions },
  ssr: { resolve: { conditions } },
  test: {
    include: ['*.test.ts'],
    benchmark: { enabled: true, include: ['*.bench.ts'] },
  },
});
