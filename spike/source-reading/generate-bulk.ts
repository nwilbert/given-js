// Writes 40 files of 50 tests each, three steps per test, one test.for of 10 rows per file.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(import.meta.dirname, 'bulk');
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir);
for (let f = 0; f < 40; f++) {
  const tests: string[] = [];
  for (let t = 0; t < 49; t++) {
    tests.push(`  test('test ${t}', () => {
    const order: Order = { total: ${t}, lines: ['coffee'] };
    Step\`a guest with an order of \${order.total} €\`;
    const paid: number = order.total + 1;
    Step\`the guest pays \${paid} € for \${order.lines.length} lines\`;
    expect(paid).toBe(${t + 1});
    Step\`the order is paid\`;
  });`);
  }
  tests.push(`  test.for(Array.from({ length: 10 }, (_, i) => ({ euros: i })))('row $euros', ({ euros }) => {
    Step\`I pay \${euros} €\`;
    Step\`the coffee \${euros > 1 ? 'is served' : 'is refused'}\`;
  });`);
  writeFileSync(
    join(dir, `bulk${String(f)}.test.ts`),
    `import { describe, expect, test } from 'vitest';
import { Step } from '../reader.ts';

interface Order {
  total: number;
  lines: string[];
}

describe('bulk ${f}', () => {
${tests.join('\n\n')}
});
`,
  );
}
