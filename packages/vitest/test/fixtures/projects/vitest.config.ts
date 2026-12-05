import { defineConfig } from 'vitest/config';
import { given } from '../../../src/plugin.ts';

const conditions = ['@given-js/source'];

export default defineConfig({
  root: import.meta.dirname,
  plugins: [given()],
  resolve: { conditions },
  ssr: { resolve: { conditions } },
  test: {
    projects: [
      { extends: true, test: { name: 'unit', include: ['unit.test.ts'] } },
      { extends: true, test: { name: 'browserish', include: ['browserish.test.ts'] } },
    ],
  },
});
