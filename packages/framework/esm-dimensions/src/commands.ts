/** @module @category Dimensions */
// Commandes d'administration. Pures : elles produisent la nouvelle couche `admin` ; une seule validation, celle du registre.
import type { AccessPort } from './ports.js';
import { buildRegistry, compareVersions, SYSTEM_ID, VERSION_PATTERN } from './registry.js';
import { checkSettings } from './settings.js';
import type {
  Assignment,
  DimensionData,
  Instance,
  Issue,
  Registry,
  Template,
  TemplateAction,
  TemplateSpec,
  VersionStatus,
} from './types.js';

export type Command =
  | { type: 'createTemplate'; template: Template }
  | { type: 'updateTemplate'; id: string; patch: Partial<Omit<Template, 'id' | 'versions'>> }
  | { type: 'deleteTemplate'; id: string }
  /** Crée un brouillon, ou remplace le brouillon de même numéro. */
  | { type: 'saveDraft'; templateId: string; version: string; spec: TemplateSpec }
  | { type: 'publishVersion'; templateId: string; version: string }
  | { type: 'deprecateVersion'; templateId: string; version: string }
  | { type: 'createInstance'; instance: Instance }
  | { type: 'updateInstance'; id: string; patch: Partial<Omit<Instance, 'id' | 'templateId'>> }
  | { type: 'deleteInstance'; id: string }
  | { type: 'setDefault'; templateId: string; instanceId: string }
  | { type: 'setAssignment'; assignment: Assignment }
  | { type: 'removeAssignment'; contribution: string }
  /** Change des réglages ; une valeur `null` retire la clé (retour à la couche inférieure). `locked` est refusé. */
  | { type: 'updateSettings'; patch: Record<string, unknown> };

export type CommandError =
  | 'LOCKED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'DUPLICATE_ID'
  | 'IN_USE'
  | 'IMMUTABLE_VERSION'
  | 'INVALID_VERSION'
  | 'VALIDATION'
  | 'PERSIST_FAILED';

export type CommandResult = { ok: true; data: DimensionData } | { ok: false; error: CommandError; issues?: Issue[] };

export interface CommandEnvironment {
  /** Couches inférieures à l'administration. */
  base: Array<DimensionData | null | undefined>;
  admin: DimensionData;
  access: AccessPort;
  locked: boolean;
  defaultName: string;
  reservedSlugs?: ReadonlyArray<string>;
}

class Refusal {
  constructor(
    readonly error: CommandError,
    readonly issues?: Issue[],
  ) {}
}

const upsert = <T>(items: T[] | undefined, key: (item: T) => string, item: T): T[] => [
  ...(items ?? []).filter((other) => key(other) !== key(item)),
  item,
];
const without = (items: string[] | undefined, id: string) => (items ?? []).filter((other) => other !== id);
const adding = (items: string[] | undefined, id: string) => [...without(items, id), id];

function transform(command: Command, env: CommandEnvironment, registry: Registry): DimensionData {
  const { admin, access } = env;
  const raw = [...env.base, admin].reduce<Map<string, Instance>>((all, layer) => {
    layer?.removed?.instances?.forEach((id) => all.delete(id));
    layer?.instances?.forEach((i) => all.set(i.id, i));
    return all;
  }, new Map());
  const template = (id: string, action: TemplateAction): Template => {
    const found = registry.templates.find((t) => t.id === id);
    if (!found || id === SYSTEM_ID) throw new Refusal('NOT_FOUND');
    if (!access.can(action, found)) throw new Refusal('FORBIDDEN');
    const { level: _level, ...rest } = found;
    return rest;
  };
  const instance = (id: string): Instance => {
    const found = raw.get(id);
    if (!found) throw new Refusal('NOT_FOUND');
    template(found.templateId, 'use');
    return found;
  };
  const withTemplate = (next: Template): DimensionData => ({
    ...admin,
    templates: upsert(admin.templates, (t) => t.id, next),
    removed: { ...admin.removed, templates: without(admin.removed?.templates, next.id) },
  });
  const withInstance = (next: Instance): DimensionData => ({
    ...admin,
    instances: upsert(admin.instances, (i) => i.id, next),
    removed: { ...admin.removed, instances: without(admin.removed?.instances, next.id) },
  });
  const withStatus = (templateId: string, version: string, status: VersionStatus, from: VersionStatus) => {
    const current = template(templateId, 'publish');
    const target = current.versions.find((v) => v.version === version);
    if (!target) throw new Refusal('NOT_FOUND');
    if (target.status !== from) throw new Refusal('IMMUTABLE_VERSION');
    return withTemplate({ ...current, versions: upsert(current.versions, (v) => v.version, { ...target, status }) });
  };

  switch (command.type) {
    case 'createTemplate': {
      if (!access.can('modify')) throw new Refusal('FORBIDDEN');
      if (registry.templates.some((t) => t.id === command.template.id) || command.template.id === SYSTEM_ID)
        throw new Refusal('DUPLICATE_ID');
      return withTemplate(command.template);
    }
    case 'updateTemplate': {
      const current = template(command.id, 'modify');
      const moved = command.patch.parent !== undefined && (command.patch.parent || null) !== current.parent;
      // Déplacer un template dans la hiérarchie invaliderait les rattachements existants.
      if (moved && Array.from(raw.values()).some((i) => i.templateId === command.id)) throw new Refusal('IN_USE');
      return withTemplate({ ...current, ...command.patch });
    }
    case 'deleteTemplate': {
      template(command.id, 'delete');
      const used =
        Array.from(raw.values()).some((i) => i.templateId === command.id) ||
        registry.templates.some((t) => t.parent === command.id);
      if (used) throw new Refusal('IN_USE');
      return {
        ...admin,
        templates: (admin.templates ?? []).filter((t) => t.id !== command.id),
        removed: { ...admin.removed, templates: adding(admin.removed?.templates, command.id) },
      };
    }
    case 'saveDraft': {
      const current = template(command.templateId, 'modify');
      if (!VERSION_PATTERN.test(command.version)) throw new Refusal('INVALID_VERSION');
      const existing = current.versions.find((v) => v.version === command.version);
      if (existing && existing.status !== 'draft') throw new Refusal('IMMUTABLE_VERSION');
      // Un nouveau numéro doit suivre les versions existantes.
      if (!existing && current.versions.some((v) => compareVersions(v.version, command.version) >= 0))
        throw new Refusal('INVALID_VERSION');
      const draft = { version: command.version, status: 'draft' as const, spec: command.spec };
      return withTemplate({ ...current, versions: upsert(current.versions, (v) => v.version, draft) });
    }
    case 'publishVersion':
      return withStatus(command.templateId, command.version, 'published', 'draft');
    case 'deprecateVersion':
      return withStatus(command.templateId, command.version, 'deprecated', 'published');
    case 'createInstance': {
      const target = template(command.instance.templateId, 'use');
      if (raw.has(command.instance.id) || command.instance.id === SYSTEM_ID) throw new Refusal('DUPLICATE_ID');
      const version = target.versions.find((v) => v.version === command.instance.version);
      if (version?.status !== 'published') throw new Refusal('INVALID_VERSION');
      return withInstance(command.instance);
    }
    case 'updateInstance':
      return withInstance({ ...instance(command.id), ...command.patch });
    case 'deleteInstance': {
      instance(command.id);
      const used = Array.from(raw.values()).some((i) => i.parentId === command.id || i.alsoIn?.includes(command.id));
      if (used) throw new Refusal('IN_USE');
      return {
        ...admin,
        instances: (admin.instances ?? []).filter((i) => i.id !== command.id),
        removed: { ...admin.removed, instances: adding(admin.removed?.instances, command.id) },
      };
    }
    case 'setDefault': {
      template(command.templateId, 'modify');
      if (!registry.instances.some((i) => i.id === command.instanceId && i.templateId === command.templateId))
        throw new Refusal('NOT_FOUND');
      return { ...admin, defaults: { ...admin.defaults, [command.templateId]: command.instanceId } };
    }
    case 'setAssignment': {
      if (!access.can('modify')) throw new Refusal('FORBIDDEN');
      const { contribution, dimensions } = command.assignment;
      if (
        typeof contribution !== 'string' ||
        !contribution.trim() ||
        !Array.isArray(dimensions) ||
        dimensions.length === 0
      )
        throw new Refusal('VALIDATION', [{ code: 'INVALID_ASSIGNMENT', target: String(contribution) }]);
      // `*` (partout) et `default` (dimension par défaut) sont toujours admis ; le reste doit désigner une instance existante.
      const unknown = dimensions.filter(
        (id) => id !== '*' && id !== SYSTEM_ID && !registry.instances.some((i) => i.id === id),
      );
      if (unknown.length)
        throw new Refusal(
          'VALIDATION',
          unknown.map((id) => ({ code: 'UNKNOWN_INSTANCE', target: `assignment:${contribution}`, detail: id })),
        );
      return {
        ...admin,
        assignments: upsert(admin.assignments, (a) => a.contribution, command.assignment),
        removed: { ...admin.removed, assignments: without(admin.removed?.assignments, contribution) },
      };
    }
    case 'removeAssignment': {
      if (!access.can('modify')) throw new Refusal('FORBIDDEN');
      return {
        ...admin,
        assignments: (admin.assignments ?? []).filter((a) => a.contribution !== command.contribution),
        removed: { ...admin.removed, assignments: adding(admin.removed?.assignments, command.contribution) },
      };
    }
    case 'updateSettings': {
      if (!access.can('modify')) throw new Refusal('FORBIDDEN');
      const refused = checkSettings(command.patch);
      if (refused.length)
        throw new Refusal(
          'VALIDATION',
          refused.map((key) => ({ code: 'INVALID_SETTING', target: 'settings', detail: key })),
        );
      const next: Record<string, unknown> = { ...admin.settings, ...command.patch };
      Object.keys(next).forEach((key) => next[key] === null && delete next[key]);
      return { ...admin, settings: next };
    }
    default:
      throw new Refusal('VALIDATION');
  }
}

const issueKey = (i: Issue) => `${i.code}|${i.target}|${i.detail ?? ''}`;

export function applyCommand(command: Command, env: CommandEnvironment): CommandResult {
  if (env.locked) return { ok: false, error: 'LOCKED' };
  const build = (admin: DimensionData) =>
    buildRegistry([...env.base, admin], { defaultName: env.defaultName, reservedSlugs: env.reservedSlugs });
  const registry = build(env.admin);
  try {
    const data = transform(command, env, registry);
    // Toute anomalie NOUVELLE refuse la commande : l'administration ne peut pas dégrader le registre.
    const known = new Set(registry.issues.map(issueKey));
    const issues = build(data).issues.filter((i) => !known.has(issueKey(i)));
    return issues.length ? { ok: false, error: 'VALIDATION', issues } : { ok: true, data };
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, error: error.error, issues: error.issues };
    return { ok: false, error: 'VALIDATION' };
  }
}
