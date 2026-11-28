import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';

// Inside this repository the examples resolve Given.js to its TypeScript sources, so they run
// without a build. A project of its own needs only the plugin.
const conditions = ['@given-js/source'];

export default defineConfig({
  root: import.meta.dirname,
  plugins: [given({ title: 'Coffee Shop Example (JavaScript)' })],
  resolve: { conditions },
  ssr: { resolve: { conditions } },
  test: { include: ['*.test.js'] },
});
