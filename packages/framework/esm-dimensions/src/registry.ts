/** @module @category Dimensions */
// Fusion des couches et validation. Fonctions pures, qui ne lèvent JAMAIS : toute anomalie est écartée et rapportée.
import { PUBLIC_SEGMENTS } from './scope.js';
import type {
  Assignment,
  DimensionData,
  EffectiveInstance,
  EffectiveTemplate,
  FieldDefinition,
  FieldValue,
  Instance,
  Issue,
  Registry,
  Template,
  TemplateVersion,
} from './types.js';

export const SYSTEM_ID = 'default';
export const SYSTEM_VERSION = '1.0.0';
export const ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return (left[i] || 0) - (right[i] || 0);
  }
  return 0;
}

/** Version proposée à la création d'une instance : la plus récente publiée. */
export function latestPublished(template: Template): TemplateVersion | undefined {
  return template.versions
    .filter((v) => v.status === 'published')
    .sort((a, b) => compareVersions(b.version, a.version))[0];
}

export function systemData(name: string): DimensionData {
  return {
    templates: [
      {
        id: SYSTEM_ID,
        name,
        versions: [{ version: SYSTEM_VERSION, status: 'published', spec: { behavior: 'flat' } }],
      },
    ],
    instances: [{ id: SYSTEM_ID, templateId: SYSTEM_ID, version: SYSTEM_VERSION, name }],
  };
}

const list = <T>(value: T[] | undefined | null): T[] => (Array.isArray(value) ? value.filter(Boolean) : []);

export function isValidValue(field: FieldDefinition, value: unknown): value is FieldValue {
  const allowed = (item: unknown) => !field.options?.length || field.options.includes(item as string);
  switch (field.type) {
    case 'string':
      return typeof value === 'string' && allowed(value);
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'string[]':
      return Array.isArray(value) && value.every((item) => typeof item === 'string' && allowed(item));
    default:
      return false;
  }
}

interface Merged {
  templates: Map<string, Template>;
  instances: Map<string, Instance>;
  assignments: Map<string, Assignment>;
  defaults: Map<string, string>;
  settings: Map<string, unknown>;
}

/** Les couches vont de la plus basse à la plus haute. Une version publiée est immuable (seul son statut évolue). */
function merge(layers: Array<DimensionData | null | undefined>, issues: Issue[]): Merged {
  const merged: Merged = {
    templates: new Map(),
    instances: new Map(),
    assignments: new Map(),
    defaults: new Map(),
    settings: new Map(),
  };
  for (const layer of layers) {
    if (!layer || typeof layer !== 'object') continue;
    list(layer.removed?.templates).forEach((id) => merged.templates.delete(id));
    list(layer.removed?.instances).forEach((id) => merged.instances.delete(id));
    list(layer.removed?.assignments).forEach((id) => merged.assignments.delete(id));

    for (const template of list(layer.templates)) {
      const previous = merged.templates.get(template.id);
      const versions = new Map((previous?.versions ?? []).map((v) => [v.version, v]));
      for (const next of list(template.versions)) {
        const known = versions.get(next.version);
        if (known && known.status !== 'draft' && JSON.stringify(known.spec) !== JSON.stringify(next.spec)) {
          issues.push({ code: 'IMMUTABLE_VERSION', target: `template:${template.id}`, detail: next.version });
          continue;
        }
        const demoted = known && known.status !== 'draft' && next.status === 'draft';
        versions.set(next.version, demoted ? known : next);
      }
      merged.templates.set(template.id, { ...previous, ...template, versions: Array.from(versions.values()) });
    }
    list(layer.instances).forEach((instance) => merged.instances.set(instance.id, instance));
    list(layer.assignments).forEach((a) => merged.assignments.set(a.contribution, a));
    Object.entries(layer.defaults ?? {}).forEach(([template, id]) => merged.defaults.set(template, id));
    Object.entries(layer.settings ?? {}).forEach(([key, value]) => {
      if (!FORBIDDEN_KEYS.has(key)) merged.settings.set(key, value);
    });
  }
  return merged;
}

function validTemplates(source: Map<string, Template>, issues: Issue[]): Map<string, EffectiveTemplate> {
  const kept = new Map<string, EffectiveTemplate>();
  for (const template of source.values()) {
    const target = `template:${template.id}`;
    if (typeof template.id !== 'string' || !ID_PATTERN.test(template.id)) {
      issues.push({ code: 'INVALID_ID', target });
      continue;
    }
    const versions = list(template.versions).filter((v) => {
      const ok = VERSION_PATTERN.test(v.version) && (v.spec?.behavior === 'flat' || v.spec?.behavior === 'tree');
      if (!ok) issues.push({ code: 'INVALID_VERSION', target, detail: String(v.version) });
      return ok;
    });
    kept.set(template.id, {
      ...template,
      name: template.name || template.id,
      parent: template.parent || null,
      slug: template.slug || template.id,
      level: 0,
      versions,
    });
  }
  // Parents inconnus et cycles : le lien est coupé (le template redevient une racine).
  for (const template of kept.values()) {
    if (template.parent && !kept.has(template.parent)) {
      issues.push({ code: 'UNKNOWN_PARENT_TEMPLATE', target: `template:${template.id}`, detail: template.parent });
      template.parent = null;
    }
  }
  for (const template of kept.values()) {
    const seen = new Set([template.id]);
    let current: EffectiveTemplate = template;
    while (current.parent) {
      if (seen.has(current.parent)) {
        issues.push({ code: 'TEMPLATE_CYCLE', target: `template:${current.id}`, detail: current.parent });
        current.parent = null;
        break;
      }
      seen.add(current.parent);
      current = kept.get(current.parent) as EffectiveTemplate;
    }
  }
  for (const template of kept.values()) {
    for (let p = template.parent; p; p = kept.get(p)!.parent) template.level++;
  }
  return kept;
}

function effectiveValues(instance: Instance, version: TemplateVersion, issues: Issue[]) {
  const { fields = {}, policy = {} } = version.spec;
  const target = `instance:${instance.id}`;
  const values = new Map<string, FieldValue>();
  for (const [name, field] of Object.entries(fields)) {
    if (!FORBIDDEN_KEYS.has(name) && field.default !== undefined) values.set(name, field.default);
  }
  for (const [name, value] of Object.entries(instance.values ?? {})) {
    const field = Object.hasOwn(fields, name) && !FORBIDDEN_KEYS.has(name) ? fields[name] : undefined;
    if (!field) issues.push({ code: 'UNKNOWN_FIELD', target, detail: name });
    else if (policy.allowOverride === false || policy.lockedFields?.includes(name))
      issues.push({ code: 'LOCKED_FIELD', target, detail: name });
    else if (!isValidValue(field, value)) issues.push({ code: 'INVALID_VALUE', target, detail: name });
    else values.set(name, value);
  }
  const missing = list(policy.requiredFields).filter((name) => !Object.hasOwn(instance.values ?? {}, name));
  missing.forEach((name) => issues.push({ code: 'MISSING_FIELD', target, detail: name }));
  return { values: Object.fromEntries(values), complete: missing.length === 0 };
}

function validInstances(
  source: Map<string, Instance>,
  templates: Map<string, EffectiveTemplate>,
  issues: Issue[],
): EffectiveInstance[] {
  const candidates = new Map<string, EffectiveInstance>();
  const specs = new Map<string, TemplateVersion>();
  // Désactiver une instance éteint sa descendance : ce n'est pas une anomalie.
  const disabled = new Set(Array.from(source.values(), (i) => (i.enabled === false ? i.id : '')));
  for (const instance of source.values()) {
    const target = `instance:${instance.id}`;
    const template = templates.get(instance.templateId);
    const version = template?.versions.find((v) => v.version === instance.version);
    if (typeof instance.id !== 'string' || !ID_PATTERN.test(instance.id)) {
      issues.push({ code: 'INVALID_ID', target });
    } else if (!template) {
      issues.push({ code: 'UNKNOWN_TEMPLATE', target, detail: instance.templateId });
    } else if (!version || version.status === 'draft') {
      issues.push({ code: 'UNUSABLE_VERSION', target, detail: instance.version });
    } else {
      const { values, complete } = effectiveValues(instance, version, issues);
      if (!complete || instance.enabled === false) continue;
      specs.set(instance.id, version);
      candidates.set(instance.id, {
        ...instance,
        name: instance.name || instance.id,
        slug: instance.slug || instance.id,
        parentId: instance.parentId || null,
        alsoIn: list(instance.alsoIn),
        order: instance.order ?? 0,
        values,
      });
    }
  }

  // Une instance n'est utilisable que si toute sa chaîne l'est : parent présent, du bon type, sans cycle, dans les limites.
  const verdicts = new Map<string, boolean>();
  const depths = new Map<string, number>();
  const children = new Map<string, number>();
  const usable = (instance: EffectiveInstance, trail: Set<string>): boolean => {
    const known = verdicts.get(instance.id);
    if (known !== undefined) return known;
    const target = `instance:${instance.id}`;
    const template = templates.get(instance.templateId)!;
    const { behavior, requireParent, limits = {} } = specs.get(instance.id)!.spec;
    const refuse = (code: string, detail?: string) => {
      issues.push({ code, target, detail });
      verdicts.set(instance.id, false);
      return false;
    };
    let depth = 0;
    let anchored = false;
    if (instance.parentId) {
      const parent = candidates.get(instance.parentId);
      if (trail.has(instance.parentId) || instance.parentId === instance.id) return refuse('INSTANCE_CYCLE');
      if (!parent) {
        if (!disabled.has(instance.parentId)) return refuse('UNKNOWN_PARENT', instance.parentId);
        verdicts.set(instance.id, false);
        return false;
      }
      const sameTemplate = parent.templateId === instance.templateId;
      if (sameTemplate ? behavior !== 'tree' : parent.templateId !== template.parent)
        return refuse('INVALID_PARENT', instance.parentId);
      // Le parent écarté a déjà son motif : la descendance suit sans le répéter.
      if (!usable(parent, new Set(trail).add(instance.id))) {
        verdicts.set(instance.id, false);
        return false;
      }
      depth = sameTemplate ? (depths.get(parent.id) ?? 0) + 1 : 0;
      anchored = !sameTemplate || hasAnchor(parent, candidates);
      const count = (children.get(parent.id) ?? 0) + 1;
      const max = specs.get(parent.id)!.spec.limits?.maxChildren;
      if (max !== undefined && count > max) return refuse('TOO_MANY_CHILDREN', parent.id);
      children.set(parent.id, count);
    }
    if (requireParent && template.parent && !anchored) return refuse('ORPHAN');
    if (limits.maxDepth !== undefined && depth > limits.maxDepth) return refuse('TOO_DEEP');
    depths.set(instance.id, depth);
    verdicts.set(instance.id, true);
    return true;
  };
  return Array.from(candidates.values())
    .filter((instance) => usable(instance, new Set()))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

function hasAnchor(instance: EffectiveInstance, all: Map<string, EffectiveInstance>): boolean {
  const seen = new Set<string>();
  for (let current = all.get(instance.parentId ?? ''); current; current = all.get(current.parentId ?? '')) {
    if (current.templateId !== instance.templateId) return true;
    if (seen.has(current.id)) return false;
    seen.add(current.id);
  }
  return false;
}

/**
 * Un slug d'adresse doit être bien formé, libre (ni route d'app, ni voisin) ; sinon repli sur l'identifiant, et
 * l'anomalie est rapportée (une commande d'administration qui la provoque est refusée).
 */
function assignSlugs<T extends { id: string; slug: string }>(
  items: T[],
  scope: (item: T) => string,
  reserved: ReadonlyArray<string>,
  kind: string,
  issues: Issue[],
): void {
  const taken = new Set(reserved.map((slug) => `|${slug}`));
  const free = (item: T, slug: string) =>
    ID_PATTERN.test(slug) && !taken.has(`|${slug}`) && !taken.has(`${scope(item)}|${slug}`);
  // Les slugs égaux à l'identifiant passent d'abord : un slug personnalisé ne peut pas usurper un identifiant.
  for (const item of [...items].sort((a, b) => Number(a.slug !== a.id) - Number(b.slug !== b.id))) {
    if (!free(item, item.slug)) {
      issues.push({ code: 'INVALID_SLUG', target: `${kind}:${item.id}`, detail: item.slug });
      item.slug = item.id;
      for (let n = 2; !free(item, item.slug); n++) item.slug = `${item.id}-${n}`;
    }
    taken.add(`${scope(item)}|${item.slug}`);
  }
}

export function buildRegistry(
  layers: Array<DimensionData | null | undefined>,
  options: { defaultName?: string; reservedSlugs?: ReadonlyArray<string> } = {},
): Registry {
  const issues: Issue[] = [];
  const merged = merge([systemData(options.defaultName || 'Default'), ...layers], issues);
  let templates = validTemplates(merged.templates, issues);
  let instances = validInstances(merged.instances, templates, issues);

  // Le défaut système s'efface dès que l'organisation a ses propres racines peuplées.
  const ownRoot = instances.some((i) => i.templateId !== SYSTEM_ID && !templates.get(i.templateId)!.parent);
  const systemUsed =
    instances.some((i) => i.parentId === SYSTEM_ID && i.id !== SYSTEM_ID) ||
    Array.from(templates.values()).some((t) => t.parent === SYSTEM_ID);
  if (ownRoot && !systemUsed) {
    templates.delete(SYSTEM_ID);
    instances = instances.filter((i) => i.templateId !== SYSTEM_ID);
  }

  const ordered = Array.from(templates.values()).sort((a, b) => {
    const order = (t: EffectiveTemplate) => latestPublished(t)?.spec.display?.order ?? 0;
    return a.level - b.level || order(a) - order(b) || a.id.localeCompare(b.id);
  });
  assignSlugs(ordered, () => 'template', [...PUBLIC_SEGMENTS, ...(options.reservedSlugs ?? [])], 'template', issues);
  assignSlugs(instances, (i) => i.templateId, [], 'instance', issues);
  const defaults: Record<string, string> = {};
  for (const template of ordered) {
    const own = instances.filter((i) => i.templateId === template.id);
    const wanted = merged.defaults.get(template.id);
    const chosen = own.find((i) => i.id === wanted) ?? own[0];
    if (wanted && chosen?.id !== wanted) {
      issues.push({ code: 'UNKNOWN_DEFAULT', target: `template:${template.id}`, detail: wanted });
    }
    if (chosen) defaults[template.id] = chosen.id;
  }
  return {
    templates: ordered,
    instances,
    assignments: Array.from(merged.assignments.values()),
    defaults,
    settings: Object.fromEntries(merged.settings),
    issues,
  };
}
