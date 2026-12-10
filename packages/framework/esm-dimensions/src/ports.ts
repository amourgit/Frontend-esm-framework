/** @module @category Dimensions */
// Ports : tout ce qui touche l'extérieur est remplaçable par le consommateur. Les implémentations par défaut ne lèvent jamais.
import type { DimensionContext, SelectionSources } from './context.js';
import type { DimensionData, TemplateAction, Template } from './types.js';

export interface UrlPort {
  read(templateIds: string[]): Record<string, string>;
  write(selection: Record<string, string>, templateIds: string[]): void;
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
}

export interface DimensionPorts {
  url: UrlPort;
  memory: MemoryPort;
  persistence: PersistencePort;
  access: AccessPort;
  resolveSelection?: (
    context: Pick<DimensionContext, 'templates' | 'instances' | 'defaults'>,
    sources: SelectionSources,
  ) => Record<string, string>;
}

const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

export function browserUrlPort(prefix = 'dim.'): UrlPort {
  return {
    read(templateIds) {
      const params = new URLSearchParams(window.location.search);
      return Object.fromEntries(
        templateIds.flatMap((id) => {
          const value = params.get(prefix + id);
          return value && ID.test(value) ? [[id, value]] : [];
        }),
      );
    },
    write(selection, templateIds) {
      const params = new URLSearchParams(window.location.search);
      const before = params.toString();
      Array.from(params.keys())
        .filter((key) => key.startsWith(prefix))
        .forEach((key) => params.delete(key));
      templateIds.forEach((id) => selection[id] && params.set(prefix + id, selection[id]));
      const query = params.toString();
      if (query === before) return;
      const { pathname, hash } = window.location;
      // `replaceState` : changer de contexte n'est pas une navigation.
      window.history.replaceState(window.history.state, '', `${pathname}${query ? `?${query}` : ''}${hash}`);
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
