import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAPABILITY_IDS } from './capabilities.js';
import { renderCapabilitiesReference } from './reference.js';

describe('référence générée', () => {
  const md = renderCapabilitiesReference();
  it('est déterministe et mentionne chaque capacité', () => {
    expect(renderCapabilitiesReference()).toBe(md);
    for (const id of CAPABILITY_IDS) expect(md).toContain(`## ${id}`);
  });
  it('docs/CAPABILITIES.generated.md est à jour (CI : dérive code/doc interdite)', () => {
    const file = readFileSync(new URL('../docs/CAPABILITIES.generated.md', import.meta.url), 'utf8');
    expect(file).toBe(md);
  });
});
