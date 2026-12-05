import { defineConfig } from 'vitest/config';
import { given } from '../../../src/plugin.ts';

const conditions = ['@given-js/source'];

export default defineConfig({
  root: import.meta.dirname,
  plugins: [given()],
  resolve: { conditions },
  ssr: { resolve: { conditions } },
  test: { include: ['*.test.ts'] },
});
