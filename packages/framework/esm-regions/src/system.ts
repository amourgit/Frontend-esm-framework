/** @module @category Regions */
import { createGlobalStore } from '@egen-civitas/esm-state';
import { applyCommand, type Command, type CommandError, summarizeChanges } from './commands.js';
import {
  DEFAULT_LAYER_ORDER,
  type LayerContext,
  flattenLayers,
  layerKey,
  layerKeys,
  type LayerScope,
  mergeDocuments,
  enforceFirmRules,
} from './layers.js';
import { browserPersistence, type LayerRecord, type PersistencePort, RegionConflictError } from './ports.js';
import { emptyDocument, sanitizeDocument } from './schema.js';
import { getFrameworkConfig } from '@egen-civitas/esm-runtime-config';
import { evaluateRouteRule, normalizePath } from './routes.js';
import type { PresentElement, RegionsDocument, Viewport } from './types.js';
import { type ResolvedTree, type ResolveOptions, resolveTree } from './tree.js';

export interface RegionSystemOptions {
  name?: string;
  persistence?: PersistencePort;
  /** Ordre de surcharge, après la proposition des apps. */
  layerOrder?: readonly LayerScope[];
  /** Région qui accueille les éléments sans place. */
  defaultRegion?: string;
  matches?: (rule: unknown) => boolean;
}

const DEFAULT_VIEWPORT: Viewport = { width: 1280, height: 800 };
const currentViewport = (): Viewport =>
  typeof window === 'undefined' ? DEFAULT_VIEWPORT : { width: window.innerWidth, height: window.innerHeight };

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
  proposals: Record<string, { rank: number; document: RegionsDocument }>;
  records: Record<string, LayerRecord | null>;
  /** Éléments déclarés, par source (un fournisseur chacune). */
  sources: Record<string, PresentElement[]>;
  elements: PresentElement[];
  draft: Draft | null;
  /** Mode sans échec : seules les propositions des apps sont appliquées. */
  safeMode: boolean;
  /** Adresse courante (sans la base de l'app) : évalue les règles `route` et `notRoute`. */
  path: string;
}

export type SystemError = CommandError | 'NO_DRAFT' | 'CONFLICT' | 'STORAGE';
export type SystemResult = { ok: true } | { ok: false; error: SystemError };

let instances = 0;

/**
 * Base de l'adresse des règles de route : celle de la dimension courante (`window.getEgenSpaBase()`, racine du SPA
 * plus la dimension active), de sorte qu'une règle `/home` vaille dans toutes les dimensions. À défaut, la racine du
 * SPA (`paths.spaBase`) ; vide si la configuration n'est pas encore prête.
 */
function spaBase(): string {
  try {
    if (typeof window !== 'undefined' && typeof window.getEgenSpaBase === 'function') return window.getEgenSpaBase();
    return getFrameworkConfig().paths.spaBase;
  } catch {
    return '';
  }
}

export function createRegionSystem(options: RegionSystemOptions = {}) {
  const persistence = options.persistence ?? browserPersistence();
  const order = options.layerOrder ?? DEFAULT_LAYER_ORDER;
  const store = createGlobalStore<RegionSystemState>(options.name ?? `egen-regions-${++instances}`, {
    context: {},
    proposals: {},
    records: {},
    sources: {},
    elements: [],
    draft: null,
    // Secours : `?regions=safe` n'applique que les propositions du code et des apps.
    path: typeof window === 'undefined' ? '/' : normalizePath(window.location?.pathname ?? '/', spaBase()),
    safeMode: typeof window !== 'undefined' && /[?&]regions=safe\b/.test(window.location?.search ?? ''),
  });
  let loads = 0;
  const get = store.getState;
  const fail = (error: SystemError): SystemResult => ({ ok: false, error });
  const ok: SystemResult = { ok: true };

  /** Propositions, par rang puis par nom : l'ordre d'arrivée des apps n'y change rien. */
  const proposals = (state = get()) =>
    Object.entries(state.proposals)
      .sort(([a, x], [b, y]) => x.rank - y.rank || a.localeCompare(b))
      .map(([, proposal]) => proposal.document);

  const saved = (state: RegionSystemState, key: string) => state.records[key]?.document ?? emptyDocument();

  /** Toutes les couches, de la plus faible à la plus forte. Avec un brouillon, la couche éditée le remplace. */
  function layers(state = get()): RegionsDocument[] {
    if (state.safeMode) return proposals(state);
    return [
      ...proposals(state),
      ...layerKeys(state.context, order).map((key) =>
        state.draft?.key === key ? state.draft.layer : saved(state, key),
      ),
    ];
  }

  /** Le document effectif sur un écran. */
  const document = (viewport = currentViewport(), state = get()) =>
    enforceFirmRules(flattenLayers(layers(state), viewport), proposals(state));

  function resolve(overrides: ResolveOptions & { viewport?: Viewport } = {}, state = get()): ResolvedTree {
    const { viewport, ...rest } = overrides;
    return resolveTree(document(viewport, state), {
      elements: state.elements,
      defaultRegion: options.defaultRegion,
      matches: (rule) => evaluateRouteRule(rule, state.path) ?? options.matches?.(rule) ?? true,
      dimension: state.context.dimension,
      includeHidden: false,
      keepHidden: true,
      ...rest,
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
    document,
    resolve,

    /** Tous les écrans définis, toutes couches confondues. */
    screens: (state = get()) =>
      Object.fromEntries(
        Object.entries(mergeDocuments(...layers(state)).screens).filter(([, range]) => range),
      ) as Record<string, NonNullable<RegionsDocument['screens'][string]>>,

    /** Proposition d'une app. Rend la fonction qui la retire. */
    propose(source: string, raw: unknown, rank = 0): () => void {
      store.setState({ proposals: { ...get().proposals, [source]: { rank, document: sanitizeDocument(raw) } } });
      return () => {
        const { [source]: _removed, ...rest } = get().proposals;
        store.setState({ proposals: rest });
      };
    },

    async setContext(context: LayerContext): Promise<void> {
      const keys = layerKeys(context, order);
      const draft = get().draft;
      // Les couches qui restent dans le contexte gardent leur dernier état lu : pas de retour fugitif à la
      // disposition par défaut le temps du rechargement.
      const records = Object.fromEntries(Object.entries(get().records).filter(([key]) => keys.includes(key)));
      store.setState({ context, records, draft: draft && keys.includes(draft.key) ? draft : null });
      await load(keys);
    },

    setElements(elements: PresentElement[], source = 'default'): void {
      if (JSON.stringify(elements) === JSON.stringify(get().sources[source] ?? [])) return;
      const sources = { ...get().sources, [source]: elements };
      store.setState({ sources, elements: Object.values(sources).flat() });
    },

    /** Chemin courant : les règles `route` et `notRoute` suivent la navigation. */
    setPath(raw: string): void {
      const path = normalizePath(raw, spaBase());
      if (path !== get().path) store.setState({ path });
    },

    setSafeMode: (safeMode: boolean) => store.setState({ safeMode, draft: null }),

    /** Ouvre un brouillon sur la couche d'une portée (`id` : par défaut, celui du contexte). */
    async edit(scope: LayerScope, id?: string): Promise<SystemResult> {
      const target = id ?? get().context[scope];
      if (!target) return fail('NOT_FOUND');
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
      });
      return ok;
    },

    execute(command: Command | Command[], viewport = currentViewport()): SystemResult {
      const state = get();
      const { draft } = state;
      if (!draft) return fail('NO_DRAFT');
      const keys = layerKeys(state.context, order);
      const at = keys.indexOf(draft.key);
      const context = {
        below: [...proposals(state), ...(at < 0 ? keys : keys.slice(0, at)).map((key) => saved(state, key))],
        viewport,
        elements: state.elements,
        defaultRegion: options.defaultRegion,
        firm: proposals(state),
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
