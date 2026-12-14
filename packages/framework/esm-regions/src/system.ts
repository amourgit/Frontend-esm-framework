/** @module @category Regions */
import { createGlobalStore } from '@egen-civitas/esm-state';
import { applyCommand, type Command, type CommandError, summarizeChanges } from './commands.js';
import {
  DEFAULT_LAYER_ORDER,
  type LayerContext,
  layerKey,
  layerKeys,
  type LayerScope,
  mergeDocuments,
} from './layers.js';
import { browserPersistence, type LayerRecord, type PersistencePort, RegionConflictError } from './ports.js';
import { can, isAdmin, type RegionAction, type RightsPolicy } from './rights.js';
import { emptyDocument, sanitizeDocument } from './schema.js';
import type { NodeKind, PresentElement, RegionsDocument } from './types.js';
import { type ResolvedTree, type ResolveOptions, resolveTree } from './tree.js';

export interface RegionSystemOptions {
  name?: string;
  persistence?: PersistencePort;
  policy?: RightsPolicy;
  /** Ordre de surcharge, après la proposition des apps. */
  layerOrder?: readonly LayerScope[];
  /** Région qui accueille les éléments sans place. */
  defaultRegion?: string;
  matches?: (rule: unknown) => boolean;
}

export interface Draft {
  scope: LayerScope;
  key: string;
  /** Version lue à l'ouverture : la publication la vérifie. */
  version: number;
  saved: RegionsDocument;
  layer: RegionsDocument;
  past: RegionsDocument[];
  future: RegionsDocument[];
}

export interface RegionSystemState {
  context: LayerContext;
  proposals: Record<string, RegionsDocument>;
  records: Record<string, LayerRecord | null>;
  /** Éléments déclarés, par source (un fournisseur chacune). */
  sources: Record<string, PresentElement[]>;
  elements: PresentElement[];
  draft: Draft | null;
  /** Mode sans échec : seules les propositions des apps sont appliquées. */
  safeMode: boolean;
}

export type SystemError = CommandError | 'NO_DRAFT' | 'CONFLICT' | 'STORAGE';
export type SystemResult = { ok: true } | { ok: false; error: SystemError };

let instances = 0;

export function createRegionSystem(options: RegionSystemOptions = {}) {
  const persistence = options.persistence ?? browserPersistence();
  const order = options.layerOrder ?? DEFAULT_LAYER_ORDER;
  const policy = options.policy ?? { grants: [], adminRoles: [] };
  const store = createGlobalStore<RegionSystemState>(options.name ?? `egen-regions-${++instances}`, {
    context: {},
    proposals: {},
    records: {},
    sources: {},
    elements: [],
    draft: null,
    safeMode: false,
  });
  let loads = 0;
  const get = store.getState;
  const roles = () => get().context.roles ?? [];
  const fail = (error: SystemError): SystemResult => ({ ok: false, error });
  const ok: SystemResult = { ok: true };

  /** Propositions fusionnées, dans un ordre indépendant de l'arrivée des apps. */
  const proposal = (state = get()) =>
    mergeDocuments(
      ...Object.keys(state.proposals)
        .sort()
        .map((source) => state.proposals[source]),
    );

  /** Couches appliquées, jusqu'à `until` exclu. */
  const layersBelow = (state: RegionSystemState, until?: string) => {
    const keys = layerKeys(state.context, order);
    const end = until ? keys.indexOf(until) : -1;
    return (end < 0 ? keys : keys.slice(0, end)).map((key) => state.records[key]?.document ?? emptyDocument());
  };

  /** Le document affiché. Avec un brouillon, la couche éditée le remplace. */
  function document(state = get()): RegionsDocument {
    const base = proposal(state);
    if (state.safeMode) return base;
    const layers = layerKeys(state.context, order).map((key) =>
      state.draft?.key === key ? state.draft.layer : (state.records[key]?.document ?? emptyDocument()),
    );
    return mergeDocuments(base, ...layers);
  }

  function resolve(overrides: ResolveOptions = {}, state = get()): ResolvedTree {
    return resolveTree(document(state), {
      elements: state.elements,
      defaultRegion: options.defaultRegion,
      matches: options.matches,
      roles: state.context.roles,
      dimension: state.context.dimension,
      includeHidden: false,
      ...overrides,
    });
  }

  async function load(keys: string[]): Promise<void> {
    const id = ++loads;
    const entries = await Promise.all(
      keys.map(async (key) => {
        try {
          const record = await persistence.load(key);
          return [key, record && { ...record, document: sanitizeDocument(record.document) }] as const;
        } catch {
          // Couche illisible : l'écran reste utilisable avec les couches inférieures.
          return [key, null] as const;
        }
      }),
    );
    if (id === loads) store.setState({ records: { ...get().records, ...Object.fromEntries(entries) } });
  }

  const unsubscribe = persistence.subscribe?.((key) => {
    if (layerKeys(get().context, order).includes(key)) void load(layerKeys(get().context, order));
  });

  function setDraft(layer: RegionsDocument): void {
    const draft = get().draft!;
    store.setState({ draft: { ...draft, layer, past: [...draft.past.slice(-99), draft.layer], future: [] } });
  }

  return {
    store,
    policy,
    document,
    resolve,
    proposal,

    /** Proposition d'une app. Rend la fonction qui la retire. */
    propose(source: string, raw: unknown): () => void {
      store.setState({ proposals: { ...get().proposals, [source]: sanitizeDocument(raw) } });
      return () => {
        const { [source]: _removed, ...rest } = get().proposals;
        store.setState({ proposals: rest });
      };
    },

    async setContext(context: LayerContext): Promise<void> {
      const keys = layerKeys(context, order);
      const draft = get().draft;
      store.setState({ context, records: {}, draft: draft && keys.includes(draft.key) ? draft : null });
      await load(keys);
    },

    setElements(elements: PresentElement[], source = 'default'): void {
      if (JSON.stringify(elements) === JSON.stringify(get().sources[source] ?? [])) return;
      const sources = { ...get().sources, [source]: elements };
      store.setState({ sources, elements: Object.values(sources).flat() });
    },

    setSafeMode: (safeMode: boolean) => store.setState({ safeMode, draft: null }),

    can: (action: RegionAction, scope: LayerScope, target?: { kind: NodeKind; id: string }) =>
      can(policy, roles(), action, scope, target),

    /** Ouvre un brouillon sur la couche d'une portée (`id` : par défaut, celui du contexte). */
    async edit(scope: LayerScope, id?: string): Promise<SystemResult> {
      const context = get().context;
      const target = id ?? (scope === 'role' ? context.roles?.[context.roles.length - 1] : context[scope]);
      if (!target) return fail('NOT_FOUND');
      const granted =
        isAdmin(policy, roles()) ||
        policy.grants.some((g) => (g.role === '*' || roles().includes(g.role)) && g.scopes.includes(scope));
      if (!granted) return fail('FORBIDDEN');
      const key = layerKey(scope, target);
      let record: LayerRecord | null;
      try {
        record = await persistence.load(key);
      } catch {
        return fail('STORAGE');
      }
      const saved = sanitizeDocument(record?.document);
      store.setState({
        records: { ...get().records, [key]: record && { ...record, document: saved } },
        draft: { scope, key, version: record?.version ?? 0, saved, layer: saved, past: [], future: [] },
        safeMode: false,
      });
      return ok;
    },

    execute(command: Command | Command[]): SystemResult {
      const state = get();
      const { draft } = state;
      if (!draft) return fail('NO_DRAFT');
      const base = proposal(state);
      const context = {
        proposal: base,
        below: mergeDocuments(base, ...layersBelow(state, draft.key)),
        scope: draft.scope,
        roles: roles(),
        policy,
        elements: state.elements,
        defaultRegion: options.defaultRegion,
      };
      // Tout ou rien : une commande refusée n'applique aucune des autres.
      let layer = draft.layer;
      for (const step of Array.isArray(command) ? command : [command]) {
        const result = applyCommand(step, { ...context, layer });
        if (result.ok === false) return fail(result.error);
        layer = result.layer;
      }
      if (layer !== draft.layer) setDraft(layer);
      return ok;
    },

    undo(): void {
      const { draft } = get();
      const layer = draft?.past[draft.past.length - 1];
      if (draft && layer)
        store.setState({
          draft: { ...draft, layer, past: draft.past.slice(0, -1), future: [draft.layer, ...draft.future] },
        });
    },

    redo(): void {
      const { draft } = get();
      const layer = draft?.future[0];
      if (draft && layer)
        store.setState({
          draft: { ...draft, layer, past: [...draft.past, draft.layer], future: draft.future.slice(1) },
        });
    },

    discard: () => store.setState({ draft: null }),

    /** Ce que la confirmation doit résumer, et à qui cela s'appliquera. */
    changes() {
      const { draft } = get();
      return draft ? { appliesTo: draft.key, items: summarizeChanges(draft.saved, draft.layer) } : null;
    },

    async publish(message?: string): Promise<SystemResult> {
      const { draft, context } = get();
      if (!draft) return fail('NO_DRAFT');
      if (draft.scope !== 'user' && !can(policy, roles(), 'publish', draft.scope)) return fail('FORBIDDEN');
      try {
        const record = await persistence.save(draft.key, draft.layer, draft.version, {
          author: context.user,
          message,
        });
        store.setState({ records: { ...get().records, [draft.key]: record }, draft: null });
        return ok;
      } catch (error) {
        // Le brouillon est conservé : l'utilisateur résout le conflit explicitement.
        return fail(error instanceof RegionConflictError ? 'CONFLICT' : 'STORAGE');
      }
    },

    /** Résolution explicite d'un conflit : repart de la version enregistrée en gardant le brouillon (`mine`). */
    async resolveConflict(choice: 'mine' | 'theirs'): Promise<SystemResult> {
      const { draft } = get();
      if (!draft) return fail('NO_DRAFT');
      const record = await persistence.load(draft.key);
      const saved = sanitizeDocument(record?.document);
      store.setState({
        records: { ...get().records, [draft.key]: record },
        draft: {
          ...draft,
          version: record?.version ?? 0,
          saved,
          layer: choice === 'mine' ? draft.layer : saved,
          past: [],
          future: [],
        },
      });
      return ok;
    },

    history: (key?: string) => {
      const target = key ?? get().draft?.key;
      return target ? persistence.history(target) : Promise.resolve([]);
    },

    /** Place une ancienne version dans le brouillon ; elle ne s'applique qu'une fois publiée. */
    async restore(version: number): Promise<SystemResult> {
      const { draft } = get();
      if (!draft) return fail('NO_DRAFT');
      const record = (await persistence.history(draft.key)).find((r) => r.version === version);
      if (!record) return fail('NOT_FOUND');
      setDraft(sanitizeDocument(record.document));
      return ok;
    },

    destroy: () => unsubscribe?.(),
  };
}

export type RegionSystem = ReturnType<typeof createRegionSystem>;

let shared: RegionSystem | null = null;

/** À appeler une fois au démarrage (shell) pour brancher droits, stockage et région par défaut. */
export function configureRegionSystem(options: RegionSystemOptions): RegionSystem {
  shared?.destroy();
  shared = createRegionSystem({ name: shared ? undefined : 'egen-regions', ...options });
  return shared;
}

export const getRegionSystem = (): RegionSystem => (shared ??= createRegionSystem({ name: 'egen-regions' }));
