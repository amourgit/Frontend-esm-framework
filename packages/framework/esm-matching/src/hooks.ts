/**
 * Hooks React : l'interface reste entièrement à la charge de l'application.
 * Ce fichier ne doit pas s'appeler `react.ts` : avec `baseUrl: src`, swc confondrait le paquet `react` avec lui.
 */
// Import par défaut : React est publié en CommonJS, les imports nommés échouent en ESM natif sous Node.
import React from 'react';
import type { MatchingEngine } from './engine.js';
import type { MatchResult, MatchRun, MatchSnapshot, RunOptions } from './types.js';

const noSubscription = () => () => {};

/** État temps réel d'un run. `selector` limite les nouveaux rendus à la partie utile (ex. un seul nœud). */
export function useMatchSnapshot<T = MatchSnapshot>(
  run: MatchRun | null,
  selector: (snapshot: MatchSnapshot) => T = (snapshot) => snapshot as unknown as T,
): T | null {
  const subscribe = React.useCallback(
    (onChange: () => void) => (run ? run.subscribe(onChange) : noSubscription()),
    [run],
  );
  // Le sélecteur doit retourner une valeur stable (une partie du snapshot ou une primitive).
  const read = () => (run ? selector(run.getSnapshot()) : null);
  return React.useSyncExternalStore(subscribe, read, read);
}

export interface UseMatchingOptions {
  /** Un nouveau `match` annule le run en cours. Défaut : vrai. */
  replace?: boolean;
}

export function useMatching(engine: MatchingEngine, { replace = true }: UseMatchingOptions = {}) {
  const [run, setRun] = React.useState<MatchRun | null>(null);
  const [result, setResult] = React.useState<MatchResult | null>(null);
  const latest = React.useRef<MatchRun | null>(null);
  const active = React.useRef(new Set<MatchRun>());

  const match = React.useCallback(
    (input: unknown, options?: RunOptions): Promise<MatchResult> => {
      if (replace) for (const previous of active.current) previous.cancel();
      const next = engine.run(input, options);
      latest.current = next;
      active.current.add(next);
      setRun(next);
      setResult(null);
      return next.result.then((value) => {
        active.current.delete(next);
        // Un run remplacé ne doit jamais écraser le résultat du dernier.
        if (latest.current === next) setResult(value);
        return value;
      });
    },
    [engine, replace],
  );

  const cancel = React.useCallback(() => latest.current?.cancel(), []);

  // Démontage : plus aucune action ne doit s'exécuter pour ce composant.
  React.useEffect(() => {
    const runs = active.current;
    return () => runs.forEach((current) => current.cancel());
  }, []);

  const snapshot = useMatchSnapshot(run);
  return {
    match,
    cancel,
    run,
    snapshot,
    result,
    isRunning: snapshot?.status === 'running' || snapshot?.status === 'applying-actions',
  };
}
