import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';

// Inside this repository the examples resolve Given.js to its TypeScript sources, so they run
// without a build. The reporter imports language.ts in Vitest's own environment, which takes the
// condition too. A project of its own needs only the plugin.
const conditions = ['@given-js/source'];

export default defineConfig({
  root: import.meta.dirname,
  plugins: [given({ title: 'Hotel Booking Example', glossary: { module: 'language.ts' } })],
  resolve: { conditions },
  ssr: { resolve: { conditions } },
  environments: { __vitest__: { resolve: { conditions } } },
  test: { include: ['*.test.ts'] },
});
