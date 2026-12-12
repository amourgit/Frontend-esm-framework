/** @module @category Dimensions */
// Ports : tout ce qui touche l'extérieur est remplaçable par le consommateur. Les implémentations par défaut ne lèvent jamais.
import { getFrameworkConfig } from '@egen-civitas/esm-runtime-config';
import type { DimensionContext, SelectionSources } from './context.js';
import type { DimensionData, Instance, TemplateAction, Template } from './types.js';

/** L'adresse et la base du SPA. Tout ce qui touche au navigateur pour la portée de dimension passe ici. */
export interface ScopePort {
  /** Vrai si le shell sait porter une dimension dans la base du SPA. */
  supported(): boolean;
  /** Adresse courante relative à la racine du SPA, ou `null` hors du SPA. */
  relative(): { path: string; suffix: string } | null;
  /** Portée déjà posée dans la base (`''` si aucune). */
  applied(): string;
  /** Pose la portée dans la base ; possible une seule fois par document. */
  apply(scope: string): void;
  /** Rechargement complet vers `<racine>/<relative>` : aucun store ni cache d'une autre dimension ne survit. */
  go(relative: string, mode: 'replace' | 'push'): void;
  /** Écran bloquant : adresse inconnue ou interdite. */
  deny(): void;
  subscribe(listener: () => void): () => void;
}

export interface MemoryPort {
  read(): Record<string, string>;
  write(selection: Record<string, string>): void;
}

export interface PersistencePort {
  load(): Promise<DimensionData | null>;
  save(data: DimensionData): Promise<void>;
}

export interface AccessPort {
  /** `template` absent : action sur le registre lui-même (créer un template). */
  can(action: TemplateAction, template?: Template): boolean;
  /** Entrée dans une instance qui déclare `access`. Absent : refusé. */
  canEnter?(instance: Instance): boolean;
  /** Attendu avant la première résolution (chargement de la session). */
  ready?(): Promise<void>;
  /** Faux : aucune dimension n'est résolue ni exposée dans l'adresse. Absent : vrai. */
  isAuthenticated?(): boolean;
  /** Vérification SERVEUR de la portée. Un refus ou une erreur bloque l'accès. */
  verify?(scope: string, selection: Record<string, string>): Promise<boolean>;
}

export interface DimensionPorts {
  url: ScopePort;
  memory: MemoryPort;
  persistence: PersistencePort;
  access: AccessPort;
  resolveSelection?: (
    context: Pick<DimensionContext, 'templates' | 'instances' | 'defaults'>,
    sources: SelectionSources,
  ) => Record<string, string>;
}

const withSlash = (value: string) => (value.endsWith('/') ? value : `${value}/`);

export function browserScopePort(): ScopePort {
  const root = () => withSlash(getFrameworkConfig().paths.spaBase || '/');
  return {
    supported: () => typeof window.setEgenSpaScope === 'function',
    relative() {
      const { pathname, search, hash } = window.location;
      const base = root();
      if (!withSlash(pathname).startsWith(base)) return null;
      return { path: pathname.slice(base.length), suffix: `${search}${hash}` };
    },
    applied: () => (window.getEgenSpaBase?.() ?? '').slice(root().length),
    apply: (scope) => window.setEgenSpaScope?.(scope),
    go(relative, mode) {
      const url = `${root()}${relative}`;
      if (mode === 'replace') window.location.replace(url);
      else window.location.assign(url);
    },
    deny() {
      if (document.getElementById('egen-scope-denied')) return;
      const french = document.documentElement.lang?.startsWith('fr') ?? true;
      const screen = document.createElement('div');
      screen.id = 'egen-scope-denied';
      screen.setAttribute('role', 'alert');
      screen.style.cssText =
        'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;gap:16px;align-items:center;' +
        'justify-content:center;background:var(--background,#fff);color:var(--foreground,#111);font-family:sans-serif';
      const message = document.createElement('p');
      message.textContent = french ? 'Page introuvable ou accès non autorisé.' : 'Page not found or access denied.';
      const home = document.createElement('a');
      home.href = root();
      home.textContent = french ? 'Revenir à l’accueil' : 'Back to home';
      screen.append(message, home);
      // Le reste de la page est retiré : rien d'une autre dimension ne reste lisible ni actionnable.
      document.body.replaceChildren(screen);
    },
    subscribe(listener) {
      window.addEventListener('popstate', listener);
      window.addEventListener('single-spa:routing-event', listener);
      return () => {
        window.removeEventListener('popstate', listener);
        window.removeEventListener('single-spa:routing-event', listener);
      };
    },
  };
}

function readJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function browserMemoryPort(key = 'egen:dimensions:selection'): MemoryPort {
  return {
    read: () => readJson<Record<string, string>>(key) ?? {},
    write(selection) {
      try {
        window.localStorage.setItem(key, JSON.stringify(selection));
      } catch {
        // Stockage indisponible (navigation privée, quota) : la mémoire est un confort, jamais une condition.
      }
    },
  };
}

export function memoryPersistence(initial: DimensionData | null = null): PersistencePort {
  let data = initial;
  return {
    load: async () => data,
    save: async (next) => {
      data = next;
    },
  };
}

export function browserPersistence(key = 'egen:dimensions:data'): PersistencePort {
  return {
    load: async () => readJson<DimensionData>(key),
    // L'échec d'écriture est remonté : la commande est alors annulée.
    save: async (data) => window.localStorage.setItem(key, JSON.stringify(data)),
  };
}

/** Refus par défaut : sans contrôle des droits branché par le consommateur, personne n'écrit. */
export const readOnlyAccess: AccessPort = { can: (action) => action === 'read' };
