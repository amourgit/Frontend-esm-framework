import { describe, expectTypeOf, it } from 'vitest';
import { planS4 } from './__fixtures__/plan-run-s4.js';
import type { Step } from './index.js';

describe('plan du run (fixture)', () => {
  it('est un Step[] : une faute de type dans la fixture fait échouer le typage', () => {
    expectTypeOf(planS4).toEqualTypeOf<Step[]>();
  });
});
