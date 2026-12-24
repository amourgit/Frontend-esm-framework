import { afterEach, describe, expect, it } from 'vitest';
import { getCsrfHeaders, setCsrfHeaderName } from './csrf';

describe('getCsrfHeaders', () => {
  afterEach(() => setCsrfHeaderName(''));

  it('n’ajoute rien sans configuration', () => {
    expect(getCsrfHeaders('POST')).toEqual({});
  });

  it('ajoute l’en-tête configuré aux seules écritures', () => {
    setCsrfHeaderName('X-Any-Csrf');
    for (const method of ['POST', 'put', 'PATCH', 'DELETE']) expect(getCsrfHeaders(method)).toEqual({ 'X-Any-Csrf': '1' });
    for (const method of ['GET', 'head', 'OPTIONS']) expect(getCsrfHeaders(method)).toEqual({});
  });
});
