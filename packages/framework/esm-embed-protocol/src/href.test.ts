import { describe, expect, it } from 'vitest';
import { buildInternalHref } from './index.js';

describe('buildInternalHref', () => {
  it('compose chemin, query et hash', () => {
    expect(buildInternalHref('/a', { query: { q: 'x y', n: 2, b: true }, hash: 'h' })).toBe('/a?q=x+y&n=2&b=true#h');
  });
  it('conserve la query existante, null retire un paramètre', () => {
    expect(buildInternalHref('/a?x=1&y=2#old', { query: { y: null, z: 3 } })).toBe('/a?x=1&z=3#old');
  });
  it('refuse une URL absolue et des options invalides', () => {
    expect(() => buildInternalHref('http://x.example')).toThrowError(/chemin interne/);
    expect(() => buildInternalHref('/a', { hash: 'a b' })).toThrowError(/hash/);
  });
});
