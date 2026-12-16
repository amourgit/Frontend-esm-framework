import { useCallback, useEffect, useRef, useState } from 'react';
import { loadSnapshot, saveSnapshot, type SnapshotOptions } from '@egen-civitas/esm-state';

/**
 * Comme `useState`, mais l'état est retrouvé après un rechargement. `key` doit être stable et propre au composant
 * (ex. `notes:brouillon`). Sauvegarde différée ; sans utilisateur connecté, se comporte comme `useState`.
 */
export function useSnapshotState<T>(key: string, initial: T | (() => T), options: SnapshotOptions = {}) {
  const { version, durable } = options;
  const [value, setValue] = useState<T>(() => {
    const restored = loadSnapshot<T>(key, { version, durable });
    return restored !== undefined ? restored : typeof initial === 'function' ? (initial as () => T)() : initial;
  });
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => saveSnapshot(key, value, { version, durable }), 300);
    return () => clearTimeout(timer.current);
  }, [key, value, version, durable]);
  return [value, useCallback((next: React.SetStateAction<T>) => setValue(next), [])] as const;
}
