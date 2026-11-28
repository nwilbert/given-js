import type { ScenarioMeta } from '@given-js/core';

declare module 'vitest' {
  interface TaskMeta {
    given?: ScenarioMeta;
  }
}
