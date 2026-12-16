/** @module @category Store */

// Instantanés d'état : ce qui permet de RETROUVER l'état d'un composant après un rechargement. Une instance vivante
// ne survit pas à un rechargement ; son état, lui, se sauve et se restaure. Toujours lié à l'utilisateur : sans
// utilisateur connecté, rien n'est lu ni écrit, et un changement d'utilisateur efface ceux de l'autre.

const PREFIX = 'egen:snapshot:';
const MAX_BYTES = 256 * 1024;
let scope: string | null = null;

export interface SnapshotOptions {
  /** Change quand le format de l'état change : un instantané d'une autre version est ignoré. */
  version?: number;
  /** Persiste entre les sessions du navigateur (`localStorage`) ; par défaut, par onglet (`sessionStorage`). */
  durable?: boolean;
}

function stores(): Storage[] {
  try {
    return typeof window === 'undefined' ? [] : [window.sessionStorage, window.localStorage];
  } catch {
    return [];
  }
}
const storage = (durable?: boolean): Storage | null => stores()[durable ? 1 : 0] ?? null;

/** Efface les instantanés dont le propriétaire n'est pas `keep` (tous si `keep` est nul). */
function purge(keep: string | null): void {
  for (const area of stores()) {
    try {
      Object.keys(area)
        .filter((key) => key.startsWith(PREFIX) && (keep === null || !key.startsWith(`${PREFIX}${keep}:`)))
        .forEach((key) => area.removeItem(key));
    } catch {
      /* stockage indisponible : rien à effacer */
    }
  }
}

/** À appeler à chaque changement de session (utilisateur connecté, ou `null` à la déconnexion). */
export function setSnapshotScope(next: string | null): void {
  if (next === scope) return;
  scope = next;
  purge(next);
}

export const clearSnapshots = (): void => purge(null);

export function saveSnapshot(key: string, data: unknown, { version = 1, durable }: SnapshotOptions = {}): boolean {
  const area = storage(durable);
  if (!scope || !area) return false;
  try {
    const raw = JSON.stringify({ v: version, d: data });
    if (raw.length > MAX_BYTES) return false;
    area.setItem(`${PREFIX}${scope}:${key}`, raw);
    return true;
  } catch {
    return false;
  }
}

export function loadSnapshot<T>(key: string, { version = 1, durable }: SnapshotOptions = {}): T | undefined {
  const area = storage(durable);
  if (!scope || !area) return undefined;
  try {
    const parsed = JSON.parse(area.getItem(`${PREFIX}${scope}:${key}`) ?? 'null') as { v?: number; d?: T } | null;
    return parsed && parsed.v === version ? parsed.d : undefined;
  } catch {
    return undefined;
  }
}

export function removeSnapshot(key: string, { durable }: SnapshotOptions = {}): void {
  if (scope) storage(durable)?.removeItem(`${PREFIX}${scope}:${key}`);
}
