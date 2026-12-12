import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createMatchingEngine, matchRule, useMatching } from './index';

const engine = createMatchingEngine({ matchers: [{ id: 'm', match: matchRule(undefined, 'equals', 'ok') }] });

describe('useMatching', () => {
  it('expose la progression et ne garde que le dernier résultat', async () => {
    const { result } = renderHook(() => useMatching(engine));
    let first: Promise<{ status: string }>;
    await act(async () => {
      first = result.current.match('non');
      await result.current.match('ok');
    });
    expect((await first!).status).toBe('cancelled');
    expect(result.current.result?.outcome).toBe('matched');
    expect(result.current.snapshot?.progress.ratio).toBe(1);
    expect(result.current.isRunning).toBe(false);
  });
});
