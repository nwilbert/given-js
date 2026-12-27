import { given } from '@given-js/vitest/plugin';
import { defineConfig } from 'vitest/config';

// Inside this repository the examples resolve Given.js to its TypeScript sources, so they run
// without a build. A project of its own needs only the plugin.
const conditions = ['@given-js/source'];

export default defineConfig({
  root: import.meta.dirname,
  plugins: [
    given({
      title: 'Table Glossary Example',
      glossary: {
        file: 'GLOSSARY.md',
        format: 'table',
        avoidColumn: 'Avoid',
        generate: 'terms.generated.ts',
      },
    }),
  ],
  resolve: { conditions },
  ssr: { resolve: { conditions } },
  test: { include: ['*.test.ts'] },
});
