import { defineConfig } from 'vitest/config';
import { given } from '../../../src/plugin.ts';

const conditions = ['@given-js/source'];

// Given.js in one project, beside one without it, as a suite with plain unit tests might have.
export default defineConfig({
  root: import.meta.dirname,
  resolve: { conditions },
  ssr: { resolve: { conditions } },
  test: {
    projects: [
      { extends: true, plugins: [given()], test: { name: 'narrated', include: ['narrated.test.ts'] } },
      { extends: true, test: { name: 'plain', include: ['plain.test.ts'] } },
    ],
  },
});
