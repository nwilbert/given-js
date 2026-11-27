import { defineConfig } from 'vitest/config';

const pool = process.env.SPIKE_POOL ?? 'forks';
const native = process.env.SPIKE_NATIVE === '1';
const nodeMaps = process.env.SPIKE_NODE_MAPS === '1';

export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: [process.env.SPIKE_INCLUDE ?? 'cases/**/*.test.{ts,js}'],
    pool,
    setupFiles: nodeMaps ? ['./enable-node-maps.ts'] : [],
    experimental: native ? { viteModuleRunner: false } : {},
  },
});
