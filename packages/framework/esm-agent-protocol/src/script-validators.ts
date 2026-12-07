/**
 * Validateurs des cibles, des observations et des scripts (décision I10 du suivi).
 *
 * Même convention que `validators.ts` : fonctions pures, sans dépendance, qui renvoient `null` si
 * la valeur est valide, sinon une phrase d'erreur précise qui nomme le champ.
 *
 * Choix de sécurité et de fiabilité :
 *  - une cible sans critère d'identification, ou avec un critère inconnu, est refusée : elle serait
 *    résolue trop largement (« le premier élément ») ou ignorerait silencieusement un critère ;
 *  - un paramètre `sensitive` ne peut porter ni valeur par défaut ni exemple : un secret ne doit
 *    jamais être écrit dans un script enregistré ;
 *  - chaque `{{nom}}` d'un script renvoie à un paramètre déclaré : pas de variable fantôme.
 */
import type { Target } from './types.js';
import {
  CAPABILITY_ID,
  EXECUTION_MODES,
  PRESENTATION_STYLES,
  SEMVER,
  bool,
  firstError,
  id,
  inspectStructure,
  integer,
  isPlainObject,
  limitsOf,
  object,
  oneOf,
  text,
  timestampIso,
} from './validators.js';
import type { ValidationLimits } from './validators.js';

/** Critères connus d'une `Target` (annexe A). */
export const TARGET_KEYS = [
  'declaredId',
  'ref',
  'role',
  'name',
  'label',
  'text',
  'within',
  'nth',
  'appId',
  'frameId',
  'route',
] as const satisfies readonly (keyof Target)[];

/** Critères qui **identifient** un élément ; les autres (`within`, `nth`, `appId`, `frameId`, `route`) le situent. */
export const TARGET_IDENTIFYING_KEYS = ['declaredId', 'ref', 'role', 'name', 'label', 'text'] as const;

/** Imbrications maximales de `within`. */
export const MAX_TARGET_DEPTH = 3;

/**
 * Portées de partage d'un script. Retrait du multitenancy (ADR-21) : `'tenant'` est devenu `'instance'` (tous les utilisateurs
 * de l'instance EGEN dédiée) ; `'tenant'` est désormais refusé par la validation.
 */
export const SCRIPT_VISIBILITIES = ['private', 'team', 'instance'] as const;
export const SCRIPT_PARAMETER_TYPES = ['text', 'number', 'date', 'choice', 'reference', 'file'] as const;
export const SCRIPT_CONDITIONS = ['ui-field-absent'] as const;
export const OBSERVATION_KINDS = [
  'route',
  'elementVisible',
  'textContains',
  'fieldValue',
  'recordField',
  'dialogClosed',
] as const;

const PARAMETER_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const PLACEHOLDER = /\{\{([^{}]*)\}\}/g;

/* ───────── validateTarget ───────── */

/** Valide une cible (`Target`) : critères connus, au moins un critère d'identification. */
export function validateTarget(
  value: unknown,
  where = 'cible',
  limitsOverride?: Partial<ValidationLimits>,
  depth = 0,
): string | null {
  const limits = limitsOf(limitsOverride);
  if (!isPlainObject(value)) return `${where} : objet attendu`;
  if (depth > MAX_TARGET_DEPTH) return `${where} : imbrication de « within » limitée à ${MAX_TARGET_DEPTH} niveaux`;
  const unknown = Object.keys(value).find((k) => !(TARGET_KEYS as readonly string[]).includes(k));
  if (unknown !== undefined) return `${where} : critère inconnu « ${unknown} »`;
  if (!TARGET_IDENTIFYING_KEYS.some((k) => value[k] !== undefined)) {
    return `${where} : au moins un critère d'identification attendu (${TARGET_IDENTIFYING_KEYS.join(', ')})`;
  }
  const stringKeys = ['declaredId', 'ref', 'role', 'name', 'label', 'text', 'appId', 'frameId', 'route'] as const;
  return firstError(
    ...stringKeys.map((k) => () => text(value, k, where, limits.maxShortTextLength, true)),
    () => integer(value, 'nth', where, 0, limits.maxArrayLength, true),
    () => (value.within === undefined ? null : validateTarget(value.within, `${where}.within`, limits, depth + 1)),
  );
}

/* ───────── validateObservation ───────── */

/** Valide une observation attendue (`Observation`, annexe A) : une forme par valeur de `observe`. */
export function validateObservation(
  value: unknown,
  where = 'observation',
  limitsOverride?: Partial<ValidationLimits>,
): string | null {
  const limits = limitsOf(limitsOverride);
  if (!isPlainObject(value)) return `${where} : objet attendu`;
  const structure = inspectStructure(value, limits.maxPayloadBytes, where);
  if (structure !== null) return structure;
  const equalsText = (): string | null => {
    const v = value.equals;
    return typeof v === 'string' && v.length <= limits.maxTextLength
      ? null
      : `${where}.equals : texte de ${limits.maxTextLength} caractères au plus attendu`;
  };
  const kind = oneOf(value, 'observe', where, OBSERVATION_KINDS);
  if (kind !== null) return kind;
  switch (value.observe) {
    case 'route':
      return text(value, 'equals', where, limits.maxShortTextLength);
    case 'elementVisible':
      return validateTarget(value.target, `${where}.target`, limits);
    case 'textContains':
      return firstError(
        () => text(value, 'text', where, limits.maxTextLength),
        () => (value.within === undefined ? null : validateTarget(value.within, `${where}.within`, limits)),
      );
    case 'fieldValue':
      return firstError(() => validateTarget(value.target, `${where}.target`, limits), equalsText);
    case 'recordField':
      return firstError(() => text(value, 'field', where, limits.maxShortTextLength), equalsText);
    default:
      return null; // dialogClosed : aucune donnée
  }
}

/* ───────── validateScript ───────── */

function validateParameters(parameters: unknown, limits: ValidationLimits): { error: string } | { names: Set<string> } {
  const w = 'script.parameters';
  if (!Array.isArray(parameters)) return { error: `${w} : liste attendue` };
  if (parameters.length > limits.maxArrayLength) return { error: `${w} : ${limits.maxArrayLength} éléments au plus` };
  const names = new Set<string>();
  for (let i = 0; i < parameters.length; i++) {
    const p: unknown = parameters[i];
    const pw = `${w}[${i}]`;
    if (!isPlainObject(p)) return { error: `${pw} : objet attendu` };
    const name = p.name;
    if (typeof name !== 'string' || name.length > 64 || !PARAMETER_NAME.test(name)) {
      return {
        error: `${pw}.name : nom d'identifiant attendu (lettres, chiffres, « _ » ; 64 caractères au plus ; ne commence pas par un chiffre)`,
      };
    }
    if (names.has(name)) return { error: `${pw}.name : « ${name} » déjà déclaré` };
    names.add(name);
    const e = firstError(
      () => text(p, 'label', pw, limits.maxShortTextLength),
      () => oneOf(p, 'type', pw, SCRIPT_PARAMETER_TYPES),
      () => bool(p, 'required', pw),
      () => (p.sensitive === undefined ? null : bool(p, 'sensitive', pw)),
      () => (p.validation === undefined ? null : object(p, 'validation', pw)),
      () =>
        p.sensitive === true && (p.default !== undefined || p.sample !== undefined)
          ? `${pw} : un paramètre sensible ne peut porter ni valeur par défaut ni exemple (un secret n'est jamais écrit dans un script)`
          : null,
    );
    if (e !== null) return { error: e };
  }
  return { names };
}

function validateAction(action: unknown, where: string, limits: ValidationLimits): string | null {
  if (!isPlainObject(action)) return `${where} : objet attendu`;
  return firstError(
    () => {
      const c = action.capability;
      return typeof c === 'string' && c.length > 0 && c.length <= limits.maxIdLength && CAPABILITY_ID.test(c)
        ? null
        : `${where}.capability : identifiant de capacité attendu (ex. « ui.click »)`;
    },
    () => (action.target === undefined ? null : validateTarget(action.target, `${where}.target`, limits)),
    () => object(action, 'params', where),
    () => (action.onlyIf === undefined ? null : oneOf(action, 'onlyIf', where, SCRIPT_CONDITIONS)),
  );
}

function validateSteps(steps: unknown, limits: ValidationLimits): string | null {
  const w = 'script.steps';
  if (!Array.isArray(steps) || steps.length === 0) return `${w} : liste non vide attendue`;
  if (steps.length > limits.maxArrayLength) return `${w} : ${limits.maxArrayLength} éléments au plus`;
  const ids = new Set<string>();
  for (let i = 0; i < steps.length; i++) {
    const s: unknown = steps[i];
    const sw = `${w}[${i}]`;
    if (!isPlainObject(s)) return `${sw} : objet attendu`;
    const e = firstError(
      () => id(s, 'stepId', sw, limits),
      () => (ids.has(s.stepId as string) ? `${sw}.stepId : « ${String(s.stepId)} » déjà utilisé` : null),
      () => text(s, 'title', sw, limits.maxShortTextLength),
      () => text(s, 'intent', sw, limits.maxTextLength),
      () => oneOf(s, 'mode', sw, EXECUTION_MODES),
      () => (s.modeLocked === undefined ? null : bool(s, 'modeLocked', sw)),
      () => (s.style === undefined ? null : oneOf(s, 'style', sw, PRESENTATION_STYLES)),
      () =>
        s.successCriteria === undefined
          ? null
          : validateObservation(s.successCriteria, `${sw}.successCriteria`, limits),
      () => {
        const actions = s.actions;
        if (!Array.isArray(actions) || actions.length === 0) return `${sw}.actions : liste non vide attendue`;
        if (actions.length > limits.maxArrayLength) return `${sw}.actions : ${limits.maxArrayLength} éléments au plus`;
        for (let j = 0; j < actions.length; j++) {
          const ae = validateAction(actions[j], `${sw}.actions[${j}]`, limits);
          if (ae !== null) return ae;
        }
        return null;
      },
    );
    if (e !== null) return e;
    ids.add(s.stepId as string);
  }
  return null;
}

function validateMeta(meta: unknown, limits: ValidationLimits): string | null {
  const w = 'script.meta';
  if (!isPlainObject(meta)) return `${w} : objet attendu`;
  return firstError(
    () => {
      const apps = meta.apps;
      if (!Array.isArray(apps) || apps.length === 0) return `${w}.apps : liste non vide de textes attendue`;
      if (apps.length > limits.maxArrayLength) return `${w}.apps : ${limits.maxArrayLength} éléments au plus`;
      return apps.every((a) => typeof a === 'string' && a.length > 0 && a.length <= limits.maxShortTextLength)
        ? null
        : `${w}.apps : textes non vides de ${limits.maxShortTextLength} caractères au plus attendus`;
    },
    () => {
      const v = meta.runtimeVersion;
      return typeof v === 'string' && v.length <= 64 && SEMVER.test(v)
        ? null
        : `${w}.runtimeVersion : version « majeure.mineure.correctif » attendue`;
    },
    () => timestampIso(meta, 'createdAt', w),
    () => {
      const av = meta.appVersions;
      if (av === undefined) return null;
      if (!isPlainObject(av)) return `${w}.appVersions : objet attendu`;
      const entries = Object.entries(av);
      if (entries.length > limits.maxArrayLength) return `${w}.appVersions : ${limits.maxArrayLength} entrées au plus`;
      return entries.every(
        ([k, v]) =>
          k.length > 0 &&
          k.length <= limits.maxShortTextLength &&
          typeof v === 'string' &&
          v.length > 0 &&
          v.length <= 64,
      )
        ? null
        : `${w}.appVersions : texte vers version attendus`;
    },
  );
}

/** Noms de variables `{{nom}}` utilisés dans les chaînes d'une valeur JSON. */
function placeholdersOf(value: unknown, found: Set<string> = new Set()): Set<string> {
  if (typeof value === 'string') {
    for (const m of value.matchAll(PLACEHOLDER)) found.add(m[1].trim());
  } else if (Array.isArray(value)) {
    for (const v of value) placeholdersOf(v, found);
  } else if (isPlainObject(value)) {
    for (const v of Object.values(value)) placeholdersOf(v, found);
  }
  return found;
}

/**
 * Valide un script enregistré (`Script`, annexe A) : identité, paramètres, étapes et actions,
 * variables `{{nom}}` déclarées, métadonnées. Voir les règles en tête de fichier.
 */
export function validateScript(value: unknown, limitsOverride?: Partial<ValidationLimits>): string | null {
  const limits = limitsOf(limitsOverride);
  const w = 'script';
  if (!isPlainObject(value)) return `${w} : objet attendu`;
  const structure = inspectStructure(value, limits.maxPayloadBytes, w);
  if (structure !== null) return structure;
  const head = firstError(
    () => id(value, 'scriptId', w, limits),
    () => integer(value, 'version', w, 1, 1_000_000),
    () => text(value, 'title', w, limits.maxShortTextLength),
    () => text(value, 'owner', w, limits.maxShortTextLength),
    () => oneOf(value, 'visibility', w, SCRIPT_VISIBILITIES),
    () => (value.needsReview === undefined ? null : bool(value, 'needsReview', w)),
  );
  if (head !== null) return head;
  const parameters = validateParameters(value.parameters, limits);
  if ('error' in parameters) return parameters.error;
  const steps = validateSteps(value.steps, limits);
  if (steps !== null) return steps;
  const meta = validateMeta(value.meta, limits);
  if (meta !== null) return meta;
  for (const name of placeholdersOf(value.steps)) {
    if (!parameters.names.has(name)) return `${w}.steps : « {{${name}}} » ne renvoie à aucun paramètre déclaré`;
  }
  return null;
}
