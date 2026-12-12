/** @module @category Dimensions */
// Contexte actif (une instance par template) et règle de visibilité. Fonctions pures.
import { SYSTEM_ID } from './registry.js';
import type { Assignment, Registry, Scope } from './types.js';

export interface TemplateSummary {
  id: string;
  slug: string;
  name: string;
  parent: string | null;
  level: number;
  selector: boolean;
  icon?: string;
}

export interface InstanceSummary {
  id: string;
  slug: string;
  templateId: string;
  name: string;
  parentId: string | null;
  alsoIn: string[];
  values: Record<string, unknown>;
}

export interface DimensionContext {
  version: 1;
  ready: boolean;
  /** Templates dans l'ordre calculé. */
  templates: TemplateSummary[];
  instances: InstanceSummary[];
  /** Instance active par template. */
  selection: Record<string, string>;
  defaults: Record<string, string>;
  assignments: Record<string, Assignment>;
  /** Réglages effectifs (moteur et consommateur) : l'interface les lit ici et suit les changements à chaud. */
  settings: Record<string, unknown>;
}

export const EMPTY_CONTEXT: DimensionContext = {
  version: 1,
  ready: false,
  templates: [],
  instances: [],
  selection: {},
  defaults: {},
  assignments: {},
  settings: {},
};

type Linked = { id: string; parentId: string | null };

/** L'instance et ses ancêtres, de la plus proche à la plus lointaine. Tolère les cycles. */
export function pathOf(instances: ReadonlyArray<Linked>, id: string | undefined): string[] {
  const byId = new Map(instances.map((i) => [i.id, i]));
  const path: string[] = [];
  for (let current = byId.get(id ?? ''); current && !path.includes(current.id);) {
    path.push(current.id);
    current = byId.get(current.parentId ?? '');
  }
  return path;
}

/** Une instance est proposable si son rattachement au template parent correspond à la branche active de celui-ci. */
export function isReachable(
  context: Pick<DimensionContext, 'templates' | 'instances' | 'selection'>,
  instance: InstanceSummary,
): boolean {
  const parentTemplate = context.templates.find((t) => t.id === instance.templateId)?.parent;
  if (!parentTemplate) return true;
  const byId = new Map(context.instances.map((i) => [i.id, i]));
  const anchors = pathOf(context.instances, instance.id)
    .map((id) => byId.get(id)!)
    .flatMap((i) => [i.parentId, ...i.alsoIn])
    .filter((id): id is string => !!id && byId.get(id)?.templateId === parentTemplate);
  if (anchors.length === 0) return true;
  const active = pathOf(context.instances, context.selection[parentTemplate]);
  return anchors.some((id) => active.includes(id));
}

export type SelectionSources = Array<Record<string, string | undefined> | undefined>;

/**
 * Résout le contexte, template par template dans l'ordre hiérarchique. `sources` va de la plus prioritaire à la moins
 * prioritaire ; le défaut puis la première instance proposable servent de repli.
 */
export function resolveSelection(
  context: Pick<DimensionContext, 'templates' | 'instances' | 'defaults'>,
  sources: SelectionSources,
): Record<string, string> {
  const selection: Record<string, string> = {};
  for (const template of context.templates) {
    const candidates = context.instances.filter(
      (i) => i.templateId === template.id && isReachable({ ...context, selection }, i),
    );
    const wanted = [...sources.map((source) => source?.[template.id]), context.defaults[template.id]];
    const chosen = wanted.find((id) => candidates.some((c) => c.id === id)) ?? candidates[0]?.id;
    if (chosen) selection[template.id] = chosen;
  }
  return selection;
}

export function toContext(
  registry: Registry,
  sources: SelectionSources,
  settings: Record<string, unknown> = {},
): DimensionContext {
  const base = {
    templates: registry.templates.map((t) => {
      const display = t.versions.filter((v) => v.status === 'published').at(-1)?.spec.display;
      return {
        id: t.id,
        slug: t.slug,
        name: t.name,
        parent: t.parent,
        level: t.level,
        selector: display?.selector !== false,
        icon: display?.icon,
      };
    }),
    instances: registry.instances.map(({ id, slug, templateId, name, parentId, alsoIn, values }) => ({
      id,
      slug,
      templateId,
      name,
      parentId,
      alsoIn,
      values,
    })),
    defaults: registry.defaults,
  };
  return {
    version: 1,
    ready: true,
    ...base,
    selection: resolveSelection(base, sources),
    assignments: Object.fromEntries(registry.assignments.map((a) => [a.contribution, a])),
    settings: { ...registry.settings, ...settings },
  };
}

export interface VisibilityOptions {
  /** Contribution sans déclaration : rattachée au défaut (`default`) ou affichée partout (`everywhere`). */
  undeclared: 'default' | 'everywhere';
  defaultScope: Scope;
}

export interface Declaration {
  dimensions?: unknown;
  scope?: unknown;
}

export interface ContributionRef {
  moduleName: string;
  name: string;
  meta?: Readonly<Record<string, unknown>>;
}

export interface Placement extends Declaration {
  /**
   * D'où vient le placement : `contribution` (affectation précise), `module` (toute l'app), `declaration` (déclaré par
   * l'app, si l'administration l'accepte) ou `default` (aucun placement : dimension par défaut).
   */
  source: 'contribution' | 'module' | 'declaration' | 'default';
}

/**
 * Le placement d'une contribution. Seule l'administration place : affectation précise, puis affectation de l'app.
 * La déclaration de l'app (`meta.dimensions`) n'est lue que si le réglage `declarations` est actif.
 */
export function placementOf(
  context: Pick<DimensionContext, 'assignments'>,
  contribution: ContributionRef,
  honorDeclarations: boolean,
): Placement {
  const exact = context.assignments[`${contribution.moduleName}/${contribution.name}`];
  if (exact) return { source: 'contribution', dimensions: exact.dimensions, scope: exact.scope };
  const app = context.assignments[contribution.moduleName];
  if (app) return { source: 'module', dimensions: app.dimensions, scope: app.scope };
  if (honorDeclarations && Array.isArray(contribution.meta?.dimensions)) {
    return {
      source: 'declaration',
      dimensions: contribution.meta?.dimensions,
      scope: contribution.meta?.dimensionScope,
    };
  }
  return { source: 'default' };
}

export function isVisibleInContext(
  declaration: Declaration,
  context: DimensionContext,
  options: VisibilityOptions,
): boolean {
  if (!context.ready) return true;
  const declared = Array.isArray(declaration.dimensions)
    ? declaration.dimensions.filter((id): id is string => typeof id === 'string' && id !== '')
    : [];
  if (declared.includes('*')) return true;
  const inDefaults = () =>
    context.templates
      .filter((t) => !t.parent)
      .every((t) => !context.selection[t.id] || context.selection[t.id] === context.defaults[t.id]);
  if (declared.length === 0) return options.undeclared === 'everywhere' || inDefaults();
  // `default` désigne toujours le contexte par défaut, que l'instance système existe encore ou non.
  if (declared.includes(SYSTEM_ID) && inDefaults()) return true;

  const scope: Scope =
    declaration.scope === 'self' || declaration.scope === 'subtree' ? declaration.scope : options.defaultScope;
  const byTemplate = new Map<string, string[]>();
  for (const id of declared) {
    const template = context.instances.find((i) => i.id === id)?.templateId;
    if (template) byTemplate.set(template, [...(byTemplate.get(template) ?? []), id]);
  }
  // Instances inconnues seulement : la contribution attend qu'elles soient créées.
  if (byTemplate.size === 0) return false;
  return Array.from(byTemplate).every(([template, ids]) => {
    const active = context.selection[template];
    if (!active) return false;
    const path = scope === 'self' ? [active] : pathOf(context.instances, active);
    return path.some((id) => ids.includes(id));
  });
}
