/**
 * Instance unique du runtime de thème, partagée par le shell et les applications.
 *
 * MICRO-FRONTENDS : ce module DOIT être partagé en singleton (`@egen-civitas/esm-theme`, `singleton: true`)
 * par toutes les applications. Si chaque application embarquait sa propre copie, plusieurs instances
 * coexisteraient et réécriraient la même balise `<style>`.
 *
 * DÉMARRAGE (stale-while-revalidate, le thème est posé AVANT le montage des applications) :
 *   1. synchrone : le thème de la dernière visite (cache `localStorage`) est appliqué, sinon le thème de repli embarqué ;
 *   2. le backend du Core est interrogé à CHAQUE démarrage, avec l'`ETag` du cache (`304` = rien à faire) ;
 *   3. la réponse est assainie, appliquée EN DIRECT (variables CSS : aucun rechargement), puis réécrite dans le cache ;
 *   4. la promesse de `setupTheme()` attend cette réponse au plus `revalidateBudgetMs` (cache présent) ou `timeoutMs`
 *      (première visite, aucun cache) : le démarrage n'est jamais tenu en otage par le réseau.
 * Ensuite : autres onglets (événement `storage`) et retour au premier plan de l'onglet gardent le thème synchronisé.
 */
import { defaultThemeStyles, type ThemeMode, type ThemeStyles } from './theme-styles.js';
import { ThemeStylesRuntime, type ThemeStylesRuntimeOptions } from './theme-styles-runtime.js';
import { fetchTheme, reportThemeApplied, type ResolvedTheme } from './client.js';
import { sanitizeThemeStyles } from './sanitize.js';
import {
  clearThemeCache,
  readThemeCache,
  themeCacheStorageKey,
  writeThemeCache,
  THEME_CACHE_KEY,
} from './theme-cache.js';

export const THEME_MODE_STORAGE_KEY = 'egen-theme-mode';

/** D'où vient le thème actuellement appliqué. */
export type ThemeOrigin = 'fallback' | 'cache' | 'network';

export interface ThemeState {
  origin: ThemeOrigin;
  checksum: string | null;
  etag: string | null;
  /** Éléments du document écartés par l'assainissement (vide si tout a été appliqué). */
  dropped: readonly string[];
}

export interface SetupThemeOptions {
  /** Identifiant d'application transmis au backend (`?app=`). */
  app?: string;
  /** Chemin relatif de même origine du thème. Défaut : `/api/theme`. */
  endpoint?: string;
  /** Mode initial si aucun choix n'est mémorisé. Défaut : `dark`. */
  defaultMode?: ThemeMode;
  /** Clé `localStorage` du choix de mode ; `null` désactive la mémorisation. Défaut : `egen-theme-mode`. */
  modeStorageKey?: string | null;
  /** Première visite (aucun cache) : attente maximale du backend avant de garder le thème de repli. Défaut : 3000 ms. */
  timeoutMs?: number;
  /** Cache présent : attente maximale de la revalidation avant de continuer avec le cache. Défaut : 600 ms. */
  revalidateBudgetMs?: number;
  /** Cache local du thème (`localStorage`). `false` : désactivé. Défaut : activé. */
  cache?: boolean;
  /** Stockage du cache (tests, stockage alternatif). Défaut : `window.localStorage`. */
  storage?: Storage | null;
  /** Revalider au retour au premier plan de l'onglet. Défaut : `true`. */
  revalidateOnFocus?: boolean;
  /** Intervalle minimal entre deux revalidations automatiques. Défaut : 60 000 ms. */
  revalidateMinIntervalMs?: number;
  /** Synchroniser les autres onglets (événement `storage`). Défaut : `true`. */
  syncTabs?: boolean;
  /** Transmettre au backend l'accusé du thème appliqué. Défaut : `true`. */
  reportApplied?: boolean;
  /** Options du runtime (élément racine, identifiant du `<style>`, format des couleurs, classe sombre, polices). */
  runtime?: ThemeStylesRuntimeOptions;
  /** En-têtes ajoutés aux écritures du thème (ex. anti-CSRF) ; évalués au moment de l’envoi. */
  writeHeaders?: () => Record<string, string>;
  /** Implémentation de `fetch` (tests). */
  fetch?: typeof fetch;
}

type PullResult = 'applied' | 'confirmed' | 'failed';

interface Active {
  runtime: ThemeStylesRuntime;
  options: SetupThemeOptions;
  etag: string | null;
  checksum: string | null;
  origin: ThemeOrigin;
  dropped: string[];
  lastPullAt: number;
  inflight: Promise<PullResult> | null;
  disposers: Array<() => void>;
}

let _active: Active | null = null;

function readStoredMode(key: string | null): ThemeMode | null {
  if (key === null || typeof window === 'undefined') return null;
  try {
    const v = window.localStorage.getItem(key);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

function storeMode(key: string | null, mode: ThemeMode): void {
  if (key === null || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, mode);
  } catch {
    // stockage indisponible (navigation privée, quota…) : non bloquant
  }
}

const cacheOn = (o: SetupThemeOptions) => o.cache !== false;
const storageOpt = (o: SetupThemeOptions) => ({ storage: o.storage });

/** Applique un document : assainissement tolérant, puis écriture stricte. Lève si même le document assaini est refusé. */
function applyDocument(a: Active, doc: unknown, origin: ThemeOrigin, checksum: string | null): ThemeStyles {
  const { styles, dropped } = sanitizeThemeStyles(doc);
  a.runtime.apply(styles);
  a.origin = origin;
  a.checksum = checksum;
  a.dropped = dropped;
  if (dropped.length) {
    console.warn(`[esm-theme] ${dropped.length} élément(s) du thème écarté(s) ou renommé(s) :`, dropped.slice(0, 20));
  }
  return styles;
}

function persist(a: Active, theme: ResolvedTheme, styles: ThemeStyles, etag: string | null): void {
  if (!cacheOn(a.options)) return;
  writeThemeCache(
    {
      app: a.options.app ?? null,
      etag,
      theme: { ...theme, styles },
      css: a.runtime.getBaseCss() ?? undefined,
      fonts: [...a.runtime.getFontHrefs()],
    },
    storageOpt(a.options),
  );
}

/**
 * Interroge le backend (avec l'`ETag` connu) et applique le thème s'il a changé. Une seule requête à la fois.
 * `applied` : nouveau thème appliqué (200) ; `confirmed` : thème en place confirmé (304) ; `failed` : état conservé.
 */
function pull(a: Active): Promise<PullResult> {
  if (a.inflight) return a.inflight;
  const { options } = a;
  const run = async (): Promise<PullResult> => {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const hasCache = a.origin !== 'fallback';
    const timer = ctrl ? setTimeout(() => ctrl.abort(), options.timeoutMs ?? 3000) : null;
    try {
      const r = await fetchTheme({
        app: options.app,
        endpoint: options.endpoint,
        etag: a.origin === 'fallback' ? null : a.etag,
        fetch: options.fetch,
        signal: ctrl?.signal,
      });
      a.lastPullAt = Date.now();
      if (r.status === 304) {
        const entry = cacheOn(options) ? readThemeCache(options.app, storageOpt(options)) : null;
        if (entry)
          writeThemeCache(
            { app: entry.app, etag: r.etag ?? entry.etag, theme: entry.theme, css: entry.css, fonts: entry.fonts },
            storageOpt(options),
          );
        return hasCache ? 'confirmed' : 'failed';
      }
      const styles = applyDocument(a, r.theme.styles, 'network', r.theme.checksum);
      a.etag = r.etag;
      persist(a, r.theme, styles, r.etag);
      if (options.reportApplied !== false) void reportThemeApplied(r.theme, { app: options.app, fetch: options.fetch, writeHeaders: options.writeHeaders });
      return 'applied';
    } catch (e) {
      console.warn('[esm-theme] Thème du backend non appliqué, thème en place conservé :', (e as Error).message);
      return 'failed';
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
  const p = run().finally(() => {
    a.inflight = null;
  });
  a.inflight = p;
  return p;
}

function teardown(): void {
  if (!_active) return;
  for (const d of _active.disposers) d();
  _active.runtime.destroy();
  _active = null;
}

/**
 * Initialise le thème global. À appeler une seule fois, au démarrage du shell.
 * Ne lève jamais : sans cache ni réseau, le thème de repli embarqué reste appliqué.
 */
export async function setupTheme(options: SetupThemeOptions = {}): Promise<ThemeStylesRuntime> {
  teardown();
  const storageKey = options.modeStorageKey === undefined ? THEME_MODE_STORAGE_KEY : options.modeStorageKey;
  const mode = readStoredMode(storageKey) ?? options.defaultMode ?? 'dark';
  const runtime = new ThemeStylesRuntime(options.runtime);
  const a: Active = {
    runtime,
    options,
    etag: null,
    checksum: null,
    origin: 'fallback',
    dropped: [],
    lastPullAt: 0,
    inflight: null,
    disposers: [],
  };
  _active = a;

  // 1. Synchrone : cache de la dernière visite, sinon thème de repli — le rendu ne dépend jamais du réseau.
  const cached = cacheOn(options) ? readThemeCache(options.app, storageOpt(options)) : null;
  let fromCache = false;
  if (cached) {
    try {
      applyDocument(a, cached.theme.styles, 'cache', cached.theme.checksum);
      a.etag = cached.etag;
      fromCache = true;
    } catch (e) {
      console.warn('[esm-theme] Cache de thème refusé, purgé :', (e as Error).message);
      clearThemeCache(options.app, storageOpt(options));
    }
  }
  if (!fromCache) runtime.apply(defaultThemeStyles);
  runtime.setMode(mode, false);

  a.disposers.push(
    runtime.subscribe((e) => {
      if (e.type === 'mode') storeMode(storageKey, e.mode);
    }),
  );

  // Autres onglets : leur thème fraîchement écrit dans le cache est appliqué ici sans requête.
  if (options.syncTabs !== false && cacheOn(options) && typeof window !== 'undefined') {
    const watched = themeCacheStorageKey(options.app ?? null);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== watched || !_active || _active !== a) return;
      const entry = readThemeCache(options.app, storageOpt(options));
      if (!entry || entry.theme.checksum === a.checksum) return;
      try {
        applyDocument(a, entry.theme.styles, 'network', entry.theme.checksum);
        a.etag = entry.etag;
      } catch {
        // document refusé : le thème en place est conservé
      }
    };
    window.addEventListener('storage', onStorage);
    a.disposers.push(() => window.removeEventListener('storage', onStorage));
  }

  // Retour au premier plan : revalidation conditionnelle (ETag), au plus une fois par intervalle.
  if (options.revalidateOnFocus !== false && typeof document !== 'undefined') {
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || _active !== a) return;
      if (Date.now() - a.lastPullAt < (options.revalidateMinIntervalMs ?? 60_000)) return;
      void pull(a);
    };
    document.addEventListener('visibilitychange', onVisible);
    a.disposers.push(() => document.removeEventListener('visibilitychange', onVisible));
  }

  // 2-4. Revalidation à CHAQUE démarrage ; le démarrage n'attend qu'un budget borné.
  const budget = fromCache ? (options.revalidateBudgetMs ?? 600) : (options.timeoutMs ?? 3000);
  const confirmed = pull(a);
  await Promise.race([confirmed, new Promise<void>((r) => setTimeout(r, budget))]);
  // Accusé du thème du cache confirmé par un 304 (le thème venu du réseau est déjà accusé dans `pull`).
  if (fromCache && options.reportApplied !== false && a.origin === 'cache') {
    void confirmed.then((r) => {
      const entry = r === 'confirmed' && _active === a ? readThemeCache(options.app, storageOpt(options)) : null;
      if (entry) void reportThemeApplied(entry.theme, { app: options.app, fetch: options.fetch, writeHeaders: options.writeHeaders });
    });
  }
  return runtime;
}

/** Instance du runtime. Lève une erreur si `setupTheme()` n'a pas encore été appelé. */
export function getTheme(): ThemeStylesRuntime {
  if (!_active) {
    throw new Error('[esm-theme] Thème non initialisé. Appelez setupTheme() au démarrage du shell.');
  }
  return _active.runtime;
}

/** État du thème appliqué (origine, empreinte, `ETag`, éléments écartés), ou `null` si non initialisé. */
export function getThemeState(): ThemeState | null {
  return _active
    ? { origin: _active.origin, checksum: _active.checksum, etag: _active.etag, dropped: _active.dropped }
    : null;
}

/** Mode courant, ou `null` si le thème n'est pas encore initialisé. */
export function getThemeMode(): ThemeMode | null {
  return _active?.runtime.getMode() ?? null;
}

/** Change le mode clair/sombre (mémorisé). Sans effet si le thème n'est pas initialisé. */
export function setThemeMode(mode: ThemeMode): void {
  _active?.runtime.setMode(mode);
}

/** Bascule le mode clair/sombre (mémorisé). Renvoie le nouveau mode, ou `null` si non initialisé. */
export function toggleThemeMode(): ThemeMode | null {
  return _active?.runtime.toggleMode() ?? null;
}

/**
 * Redemande le thème au backend (avec l'`ETag` connu) et l'applique s'il a changé.
 * Renvoie `true` si un NOUVEAU thème a été appliqué.
 */
export async function reloadTheme(): Promise<boolean> {
  const a = _active;
  if (!a) return false;
  return (await pull(a)) === 'applied';
}

/** Oublie le thème mémorisé (à appeler à la déconnexion : le prochain démarrage repart du backend). */
export function resetThemeCache(): void {
  if (_active) clearThemeCache(_active.options.app, storageOpt(_active.options));
  else clearThemeCache(undefined);
}

export { THEME_CACHE_KEY };
