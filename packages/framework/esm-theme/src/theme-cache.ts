/**
 * Cache de démarrage du thème (localStorage) — la copie locale du thème servi par le backend du Core.
 *
 * Rôle : à chaque démarrage, le thème de la dernière visite est appliqué IMMÉDIATEMENT (même avant la réponse du
 * backend), puis revalidé par `ETag` ; la réponse du backend remplace l'entrée. Le script de démarrage du shell relit
 * la même entrée pour poser le CSS dès la première peinture (voir `bootstrap.js` du shell : clé et forme identiques).
 *
 * Jamais bloquant : stockage indisponible, plein ou corrompu = comme s'il n'y avait pas de cache.
 */
import type { ResolvedTheme } from './client.js';

export const THEME_CACHE_KEY = 'egen-theme-cache';
export const THEME_CACHE_VERSION = 1;
/** Au-delà, le CSS pré-généré n'est pas stocké (il est recalculé depuis `theme.styles`). */
const MAX_CSS_BYTES = 600 * 1024;

export interface ThemeCacheEntry {
  v: typeof THEME_CACHE_VERSION;
  /** Identifiant d'application du `?app=` demandé (`null` : aucun). */
  app: string | null;
  etag: string | null;
  savedAt: number;
  theme: ResolvedTheme;
  /** Bloc CSS de base déjà généré (`:root{…} .dark{…}`) : posé tel quel au démarrage, avant tout JavaScript du Core. */
  css?: string;
  /** Feuilles de polices à charger au démarrage. */
  fonts?: string[];
}

const keyFor = (app?: string | null, base = THEME_CACHE_KEY) => (app ? `${base}:${app}` : base);

function storageOf(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function readThemeCache(
  app?: string | null,
  options: { storage?: Storage | null; key?: string } = {},
): ThemeCacheEntry | null {
  const st = storageOf(options.storage);
  if (!st) return null;
  try {
    const raw = st.getItem(keyFor(app, options.key));
    if (!raw) return null;
    const e = JSON.parse(raw) as unknown;
    if (!isRecord(e) || e.v !== THEME_CACHE_VERSION || !isRecord(e.theme) || !isRecord(e.theme.styles)) return null;
    if ((e.app ?? null) !== (app ?? null)) return null;
    if (typeof e.theme.checksum !== 'string' || !isRecord(e.theme.sources)) return null;
    return e as unknown as ThemeCacheEntry;
  } catch {
    return null;
  }
}

/** Écrit l'entrée ; renvoie `false` si le stockage refuse (plein, désactivé). Réessaie sans le CSS pré-généré. */
export function writeThemeCache(
  entry: Omit<ThemeCacheEntry, 'v' | 'savedAt'>,
  options: { storage?: Storage | null; key?: string } = {},
): boolean {
  const st = storageOf(options.storage);
  if (!st) return false;
  const full: ThemeCacheEntry = { ...entry, v: THEME_CACHE_VERSION, savedAt: Date.now() };
  if (full.css && full.css.length > MAX_CSS_BYTES) delete full.css;
  const k = keyFor(entry.app, options.key);
  try {
    st.setItem(k, JSON.stringify(full));
    return true;
  } catch {
    try {
      delete full.css;
      st.setItem(k, JSON.stringify(full));
      return true;
    } catch {
      return false;
    }
  }
}

export function clearThemeCache(app?: string | null, options: { storage?: Storage | null; key?: string } = {}): void {
  try {
    storageOf(options.storage)?.removeItem(keyFor(app, options.key));
  } catch {
    // non bloquant
  }
}

export const themeCacheStorageKey = keyFor;
