import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const reexports = (file: string) =>
  [...readFileSync(join(process.cwd(), 'src', file), 'utf8').matchAll(/^export \* from '([^']+)';/gm)].map((m) => m[1]);

describe('entrées du framework', () => {
  it('internal (partagée par le shell) couvre tout index (ce contre quoi les apps compilent)', () => {
    const shared = new Set(reexports('internal.ts'));
    expect(reexports('index.ts').filter((name) => !shared.has(name))).toEqual([]);
  });
});
