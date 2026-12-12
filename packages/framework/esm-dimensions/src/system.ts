/** @module @category Dimensions */
import { type Contribution, invalidateVisibility, registerVisibilityPolicy } from '@egen-civitas/esm-extensions';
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
  browserScopePort,
  type DimensionPorts,
  memoryPersistence,
  readOnlyAccess,
} from './ports.js';
import { buildRegistry, SYSTEM_ID } from './registry.js';
import { DEFAULT_SETTINGS, type DimensionSettings, effectiveSettings } from './settings.js';
import { PUBLIC_SEGMENTS, resolveScope, scopePath, splitScope, urlScope } from './scope.js';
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
  /** Premiers segments des routes d'apps : interdits comme slugs de templates. */
  reservedSlugs?: string[];
  /** Surcharge de la règle de visibilité ; `fallback` donne le verdict standard. */
  isVisible?: (contribution: Contribution, context: DimensionContext, fallback: () => boolean) => boolean;
}

export interface DimensionSystem {
  /**
   * Résout le contexte et pose la dimension dans la base du SPA. La promesse reste en attente tant que l'adresse est
   * refusée ou en cours de redirection : l'attendre avant de démarrer le routage empêche tout montage indu.
   */
  start(): Promise<void>;
  /** Recontrôle l'adresse, la session, les droits et le serveur. */
  revalidate(): Promise<void>;
  /** Relit la couche persistée (modifiée par un autre onglet ou le serveur). */
  reload(): Promise<void>;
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
    url: browserScopePort(),
    memory: browserMemoryPort(),
    persistence: memoryPersistence(),
    access: readOnlyAccess,
    ...options.ports,
  };
  const store = getDimensionContextStore();
  const base = () => [sources.preset, sources.config];
  // Le nom par défaut dépend des réglages, eux-mêmes lus dans les couches : on lit d'abord sans nom, puis on le résout.
  const build = () => {
    const reservedSlugs = options.reservedSlugs;
    const first = buildRegistry([...base(), admin], { reservedSlugs });
    const name = effectiveSettings(baseSettings, first.settings).defaultName;
    return name === DEFAULT_SETTINGS.defaultName
      ? first
      : buildRegistry([...base(), admin], { defaultName: name, reservedSlugs });
  };
  let registry = build();
  let settings = effectiveSettings(baseSettings, registry.settings);
  let cleanups: Array<() => void> = [];
  let started = false;
  let queue: Promise<unknown> = Promise.resolve();

  /** Vrai dès que la page quitte ou refuse l'adresse : plus rien ne doit changer. */
  let halted = false;
  const scoped = () => settings.urlSync && ports.url.supported();
  const memory = () => (settings.remember ? ports.memory.read() : {});
  const authenticated = () => ports.access.isAuthenticated?.() ?? true;

  /** Le registre réduit aux instances où l'utilisateur peut entrer (un refus s'étend à la descendance). */
  function accessible(): Registry {
    const byId = new Map(registry.instances.map((i) => [i.id, i]));
    const allowed = (id: string) =>
      pathOf(registry.instances, id).every((step) => {
        const instance = byId.get(step)!;
        return !instance.access?.length || (ports.access.canEnter?.(instance) ?? false);
      });
    return { ...registry, instances: registry.instances.filter((i) => allowed(i.id)) };
  }

  function view(selectionSources: SelectionSources): DimensionContext {
    const next = toContext(accessible(), selectionSources, settings as unknown as Record<string, unknown>);
    if (ports.resolveSelection) next.selection = ports.resolveSelection(next, selectionSources);
    return next;
  }

  /** Chemin de la dimension par défaut déclarée, indépendamment des droits de l'utilisateur. */
  function home(): string {
    const full = toContext(registry, []);
    return scopePath(full, (ports.resolveSelection ?? resolveSelection)(full, []));
  }

  function commit(next: DimensionContext): void {
    if (JSON.stringify(store.getState()) === JSON.stringify(next)) return;
    store.setState(next, true);
    invalidateVisibility();
  }

  function remember(): void {
    if (settings.remember) ports.memory.write(store.getState().selection);
  }

  function halt(action: () => void): false {
    halted = true;
    action();
    return false;
  }
  const redirect = (relative: string) => halt(() => ports.url.go(relative, 'replace'));

  /** Met l'adresse, la base et le contexte d'accord. Faux : la page est refusée ou va être rechargée. */
  function enforce(booting: boolean): boolean {
    if (halted) return false;
    const address = ports.url.relative();
    if (!address || !ports.url.supported()) {
      commit(view(booting ? [memory()] : [store.getState().selection, memory()]));
      return true;
    }
    const applied = ports.url.applied();
    const { path } = address;
    const split = splitScope(path, [...registry.templates.map((t) => t.slug), SYSTEM_ID]);
    const isPublic = PUBLIC_SEGMENTS.includes(split.rest.split('/')[0]);
    // L'adresse est la seule source de la dimension : sans segment, c'est le défaut. La mémoire ne sert qu'hors portée.
    const fallbacks = [store.getState().selection, memory()];

    if (!settings.urlSync || isPublic || !authenticated()) {
      // Sans dimension dans la base. Non connecté : l'adresse demandée est gardée pour le retour après connexion.
      const unscoped = !settings.urlSync || isPublic ? split.rest : path;
      if (applied || unscoped !== path) return redirect(`${unscoped}${address.suffix}`);
      commit(view(fallbacks));
      return true;
    }

    // Ancienne portée « système » (favori) alors que l'organisation a défini les siennes.
    if (split.pairs[0]?.[0] === SYSTEM_ID && !registry.templates.some((t) => t.id === SYSTEM_ID))
      return redirect(`${split.rest}${address.suffix}`);

    const context = view([]);
    const resolution = resolveScope(context, split, home(), ports.resolveSelection ?? resolveSelection);
    if (!resolution) return halt(() => ports.url.deny());

    const canonical = `${resolution.scope}${resolution.rest}`;
    if (canonical !== path) return redirect(`${canonical}${address.suffix}`);
    if (resolution.scope !== applied) {
      // La base ne change jamais sous des apps montées.
      if (!booting || applied) return redirect(`${canonical}${address.suffix}`);
      ports.url.apply(resolution.scope);
    }
    commit({ ...context, selection: resolution.selection });
    remember();
    return true;
  }

  /** Après un changement de configuration : la sélection est conservée et l'adresse réalignée si besoin. */
  function realign(): void {
    if (halted) return;
    const next = view([store.getState().selection, memory()]);
    const address = ports.url.relative();
    const applied = ports.url.applied();
    if (address && scoped() && authenticated()) {
      const scope = urlScope(next, next.selection, home());
      const rest = address.path.startsWith(applied) ? address.path.slice(applied.length) : address.path;
      if (scope !== applied && !PUBLIC_SEGMENTS.includes(rest.split('/')[0])) {
        redirect(`${scope}${rest}${address.suffix}`);
        return;
      }
    }
    commit(next);
  }

  async function verify(): Promise<boolean> {
    // La racine est aussi une dimension (celle par défaut) : elle est vérifiée comme les autres.
    const address = ports.url.relative();
    if (!ports.access.verify || !address || !scoped() || !authenticated()) return true;
    const scope = ports.url.applied();
    if (PUBLIC_SEGMENTS.includes(address.path.slice(scope.length).split('/')[0])) return true;
    try {
      if (await ports.access.verify(scope, store.getState().selection)) return true;
    } catch (error) {
      console.error('Dimensions: the server check failed', error);
    }
    return halt(() => ports.url.deny());
  }

  async function revalidate(): Promise<void> {
    if (started && enforce(false)) await verify();
  }

  function rebuild(): void {
    registry = build();
    settings = effectiveSettings(baseSettings, registry.settings);
    if (started) {
      realign();
      // Un réglage peut changer le verdict sans changer le contexte (ex. politique des contributions sans placement).
      invalidateVisibility();
    }
  }

  async function load(): Promise<void> {
    try {
      admin = (await ports.persistence.load()) ?? {};
    } catch (error) {
      console.warn('Dimensions: persisted data could not be loaded', error);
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
      await load();
      await ports.access.ready?.();
      registry = build();
      settings = effectiveSettings(baseSettings, registry.settings);
      registry.issues.forEach((issue) => console.warn('Dimensions:', issue.code, issue.target, issue.detail ?? ''));
      const allowed = enforce(true) && (await verify());
      cleanups = [
        registerVisibilityPolicy({ name: VISIBILITY_POLICY_NAME, priority: 1000, isVisible }),
        ports.url.subscribe(() => void revalidate()),
      ];
      if (!allowed) await new Promise<never>(() => {});
    },

    revalidate,

    async reload() {
      await load();
      rebuild();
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
      const next = view([wanted, context.selection]);
      const address = ports.url.relative();
      const applied = ports.url.applied();
      if (address && scoped() && authenticated()) {
        // Changer de dimension recharge la page sur la nouvelle adresse (même route d'app).
        const scope = urlScope(next, next.selection, home());
        if (scope === applied) {
          commit(next);
          remember();
          return true;
        }
        if (settings.remember) ports.memory.write(next.selection);
        const rest = address.path.startsWith(applied) ? address.path.slice(applied.length) : address.path;
        halted = true;
        ports.url.go(`${scope}${rest}`, 'push');
        return true;
      }
      commit(next);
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
          reservedSlugs: options.reservedSlugs,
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
