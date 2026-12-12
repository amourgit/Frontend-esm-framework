/** @module @category Dimensions */
import {
  type Contribution,
  invalidateVisibility,
  registerVisibilityPolicy,
} from '@egen-civitas/esm-extensions';
import { applyCommand, type Command, type CommandResult } from './commands.js';
import {
  type DimensionContext,
  isVisibleInContext,
  pathOf,
  placementOf,
  resolveSelection,
  type SelectionSources,
  toContext,
  type VisibilityOptions,
} from './context.js';
import {
  browserMemoryPort,
  browserUrlPort,
  type DimensionPorts,
  memoryPersistence,
  readOnlyAccess,
} from './ports.js';
import { buildRegistry, SYSTEM_ID } from './registry.js';
import { DEFAULT_SETTINGS, type DimensionSettings, effectiveSettings } from './settings.js';
import { getDimensionContextStore } from './store.js';
import type { DimensionData, Registry } from './types.js';

export const VISIBILITY_POLICY_NAME = 'egen-dimensions';

export { DEFAULT_SETTINGS, type DimensionSettings } from './settings.js';

export interface DimensionSources {
  preset?: DimensionData | null;
  config?: DimensionData | null;
}

export interface DimensionSystemOptions {
  sources?: DimensionSources;
  settings?: Partial<DimensionSettings>;
  ports?: Partial<DimensionPorts>;
  /** Surcharge de la règle de visibilité ; `fallback` donne le verdict standard. */
  isVisible?: (contribution: Contribution, context: DimensionContext, fallback: () => boolean) => boolean;
}

export interface DimensionSystem {
  start(): Promise<void>;
  stop(): void;
  /** Choisit une instance ; les templates parents suivent sa branche. */
  select(templateId: string, instanceId: string): boolean;
  execute(command: Command): Promise<CommandResult>;
  /** Remplace les couches de configuration (rechargement à chaud). */
  setSources(sources: DimensionSources): void;
  /** Remplace la base des réglages (code du consommateur) ; l'administration garde la priorité. */
  setSettings(settings: Partial<DimensionSettings>): void;
  /** Réglages effectifs du moteur. */
  getSettings(): DimensionSettings;
  getRegistry(): Registry;
}

export function createDimensionSystem(options: DimensionSystemOptions = {}): DimensionSystem {
  let sources = options.sources ?? {};
  let baseSettings: Partial<DimensionSettings> = { ...options.settings };
  let admin: DimensionData = {};
  const ports: DimensionPorts = {
    url: browserUrlPort(),
    memory: browserMemoryPort(),
    persistence: memoryPersistence(),
    access: readOnlyAccess,
    ...options.ports,
  };
  const store = getDimensionContextStore();
  const base = () => [sources.preset, sources.config];
  // Le nom par défaut dépend des réglages, eux-mêmes lus dans les couches : on lit d'abord sans nom, puis on le résout.
  const build = () => {
    const first = buildRegistry([...base(), admin]);
    const name = effectiveSettings(baseSettings, first.settings).defaultName;
    return name === DEFAULT_SETTINGS.defaultName ? first : buildRegistry([...base(), admin], { defaultName: name });
  };
  let registry = build();
  let settings = effectiveSettings(baseSettings, registry.settings);
  let cleanups: Array<() => void> = [];
  let started = false;
  let queue: Promise<unknown> = Promise.resolve();

  const templateIds = () => registry.templates.map((t) => t.id).filter((id) => id !== SYSTEM_ID);
  const fromUrl = () => (settings.urlSync ? ports.url.read(templateIds()) : {});

  function publish(selectionSources: SelectionSources): void {
    const next = toContext(registry, selectionSources, settings as unknown as Record<string, unknown>);
    if (ports.resolveSelection) next.selection = ports.resolveSelection(next, selectionSources);
    if (settings.urlSync) ports.url.write(next.selection, templateIds());
    if (JSON.stringify(store.getState()) === JSON.stringify(next)) return;
    store.setState(next, true);
    invalidateVisibility();
  }

  function remember(): void {
    if (settings.remember) ports.memory.write(store.getState().selection);
  }

  function rebuild(): void {
    registry = build();
    settings = effectiveSettings(baseSettings, registry.settings);
    if (started) {
      publish([store.getState().selection]);
      // Un réglage peut changer le verdict sans changer le contexte (ex. politique des contributions sans placement).
      invalidateVisibility();
    }
  }

  function isVisible(contribution: Contribution): boolean {
    const context = store.getState();
    const standard = () => {
      const placement = placementOf(context, contribution, settings.declarations);
      return isVisibleInContext(placement, context, settings);
    };
    return options.isVisible ? options.isVisible(contribution, context, standard) : standard();
  }

  return {
    async start() {
      if (started) return;
      started = true;
      try {
        admin = (await ports.persistence.load()) ?? {};
      } catch (error) {
        console.warn('Dimensions: persisted data could not be loaded', error);
      }
      registry = build();
      settings = effectiveSettings(baseSettings, registry.settings);
      registry.issues.forEach((issue) => console.warn('Dimensions:', issue.code, issue.target, issue.detail ?? ''));
      publish([fromUrl(), settings.remember ? ports.memory.read() : {}]);
      remember();
      cleanups = [
        registerVisibilityPolicy({ name: VISIBILITY_POLICY_NAME, priority: 1000, isVisible }),
        ports.url.subscribe(() => {
          const wanted = fromUrl();
          const { selection } = store.getState();
          // Une navigation peut perdre les paramètres : le contexte courant est alors conservé et réécrit.
          publish([wanted, selection]);
          remember();
        }),
      ];
    },

    stop() {
      cleanups.splice(0).forEach((cleanup) => cleanup());
      started = false;
    },

    select(templateId, instanceId) {
      const context = store.getState();
      if (!context.instances.some((i) => i.id === instanceId && i.templateId === templateId)) return false;
      const byId = new Map(context.instances.map((i) => [i.id, i]));
      const wanted: Record<string, string> = {};
      // La branche de l'instance choisie impose ses ancêtres aux templates parents.
      for (const id of pathOf(context.instances, instanceId)) wanted[byId.get(id)!.templateId] ??= id;
      const resolve = ports.resolveSelection ?? resolveSelection;
      if (resolve(context, [wanted, context.selection])[templateId] !== instanceId) return false;
      publish([wanted, context.selection]);
      remember();
      return true;
    },

    execute(command) {
      // Les commandes sont mises en file : deux écritures simultanées ne peuvent pas s'écraser.
      const run = queue.then(async (): Promise<CommandResult> => {
        const result = applyCommand(command, {
          base: base(),
          admin,
          access: ports.access,
          locked: settings.locked,
          defaultName: settings.defaultName,
        });
        if (!result.ok) return result;
        try {
          await ports.persistence.save(result.data);
        } catch (error) {
          console.error('Dimensions: the change could not be saved', error);
          return { ok: false, error: 'PERSIST_FAILED' };
        }
        admin = result.data;
        rebuild();
        return result;
      });
      queue = run.catch(() => undefined);
      return run;
    },

    setSources(next) {
      sources = next;
      rebuild();
    },

    setSettings(next) {
      baseSettings = { ...baseSettings, ...next };
      rebuild();
    },

    getSettings: () => settings,

    getRegistry: () => registry,
  };
}
