import { defineConfig } from 'vitest/config';

// The packed packages' suite (pnpm test:packed). It installs the tarballs itself and resolves
// nothing to the sources.
export default defineConfig({
  test: { include: ['test/packed.test.ts'] },
});
