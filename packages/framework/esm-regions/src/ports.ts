/** @module @category Regions */
// Tout ce qui touche l'extérieur est remplaçable : un service backend implémentera `PersistencePort`.
import { isObject, sanitizeDocument } from './schema.js';
import type { RegionsDocument } from './types.js';

export interface LayerRecord {
  version: number;
  document: RegionsDocument;
  /** Journal des publications. */
  author?: string;
  at: string;
  message?: string;
}

export class RegionConflictError extends Error {
  constructor(readonly current: LayerRecord | null) {
    super('La couche a été modifiée par ailleurs');
    this.name = 'RegionConflictError';
  }
}

export interface PersistencePort {
  load(key: string): Promise<LayerRecord | null>;
  /** Rejette avec `RegionConflictError` si la version enregistrée n'est plus `expectedVersion` (0 : aucune). */
  save(
    key: string,
    document: RegionsDocument,
    expectedVersion: number,
    info: { author?: string; message?: string },
  ): Promise<LayerRecord>;
  /** De la plus récente à la plus ancienne. */
  history(key: string): Promise<LayerRecord[]>;
  subscribe?(listener: (key: string) => void): () => void;
}

interface Storage {
  read(key: string): LayerRecord[];
  write(key: string, records: LayerRecord[]): void;
}

function persistenceOn(storage: Storage, limit: number): PersistencePort {
  return {
    load: async (key) => storage.read(key)[0] ?? null,
    history: async (key) => storage.read(key),
    async save(key, document, expectedVersion, info) {
      const records = storage.read(key);
      const current = records[0] ?? null;
      if ((current?.version ?? 0) !== expectedVersion) throw new RegionConflictError(current);
      const record = { ...info, version: expectedVersion + 1, document, at: new Date().toISOString() };
      storage.write(key, [record, ...records].slice(0, limit));
      return record;
    },
  };
}

export function memoryPersistence(limit = 50): PersistencePort {
  const data = new Map<string, LayerRecord[]>();
  return persistenceOn({ read: (k) => data.get(k) ?? [], write: (k, v) => void data.set(k, v) }, limit);
}

/** Stockage navigateur, synchronisé entre onglets. Provisoire tant qu'aucun serveur n'est branché. */
export function browserPersistence(prefix = 'egen:regions:', limit = 20): PersistencePort {
  const read = (key: string): LayerRecord[] => {
    try {
      const raw: unknown = JSON.parse(window.localStorage.getItem(prefix + key) ?? '[]');
      return Array.isArray(raw)
        ? raw
            .filter((r) => isObject(r) && typeof r.version === 'number')
            .map((r) => ({ ...(r as unknown as LayerRecord), document: sanitizeDocument((r as any).document) }))
        : [];
    } catch {
      return [];
    }
  };
  return {
    // Un échec d'écriture (quota) est remonté : la publication échoue et le brouillon est conservé.
    ...persistenceOn({ read, write: (k, v) => window.localStorage.setItem(prefix + k, JSON.stringify(v)) }, limit),
    subscribe(listener) {
      const onStorage = (event: StorageEvent) => {
        if (event.key?.startsWith(prefix)) listener(event.key.slice(prefix.length));
      };
      window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    },
  };
}
