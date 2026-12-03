/**
 * Validateurs d'exécution du protocole `egen-agent.v1` (étape F1.3).
 *
 * Fonctions pures, sans dépendance. Convention de `esm-embed-protocol` (`validateCall`) :
 * elles renvoient `null` si la valeur est valide, sinon **une phrase d'erreur précise**
 * qui nomme le champ en cause.
 *
 * Règles communes :
 *  - une valeur mal formée ne franchit jamais le validateur : types incorrects, longueurs,
 *    tailles et nombres hors bornes sont refusés ;
 *  - les valeurs inconnues d'une **énumération fermée** (commande, plan, classe de risque…)
 *    sont refusées ;
 *  - les clés `__proto__`, `constructor` et `prototype` sont refusées partout (pollution de prototype) ;
 *  - les champs supplémentaires inoffensifs sont **tolérés** : l'ajout futur d'un champ ne casse
 *    aucun client existant (étape F2.2).
 */
import type { ExecutionMode, Plane, PresentationStyle, RiskClass } from './types.js';
import type { RunCommand } from './messages.js';

/* ───────── Bornes ───────── */

export interface ValidationLimits {
  /** Taille maximale estimée d'un message ou d'un descripteur (octets approximatifs). */
  maxPayloadBytes: number;
  /** Longueur maximale d'un identifiant (`id`, `runId`, `callId`, `actionId`…). */
  maxIdLength: number;
  /** Longueur maximale d'un libellé court (titre, nom, propriétaire, route). */
  maxShortTextLength: number;
  /** Longueur maximale d'un texte long (description). */
  maxTextLength: number;
  /** Nombre maximal d'éléments d'une liste. */
  maxArrayLength: number;
  /** Longueur maximale d'un JWS compact (il porte `tool` et `arguments` : au-delà, passer le contenu par référence). */
  maxJwsLength: number;
  /** Délai maximal admis pour `timeoutMs` (ms). */
  maxTimeoutMs: number;
  /** Taille maximale estimée d'un schéma JSON (`parameters`, `result`). */
  maxSchemaBytes: number;
}

/** Bornes par défaut (provisoires jusqu'à la phase F10). Surchargeables à chaque appel. */
export const DEFAULT_VALIDATION_LIMITS: Readonly<ValidationLimits> = Object.freeze({
  maxPayloadBytes: 256 * 1024,
  maxIdLength: 200,
  maxShortTextLength: 256,
  maxTextLength: 8192,
  maxArrayLength: 500,
  maxJwsLength: 64 * 1024,
  maxTimeoutMs: 3_600_000,
  maxSchemaBytes: 64 * 1024,
});

/** Profondeur maximale d'une valeur, et nombre maximal de nœuds parcourus. */
export const MAX_DEPTH = 20;
export const MAX_NODES = 100_000;

/** Clés refusées partout (pollution de prototype). */
export const FORBIDDEN_KEYS: readonly string[] = Object.freeze(['__proto__', 'constructor', 'prototype']);

/* ───────── Énumérations fermées (alignées sur l'annexe A et §17.4) ───────── */

export const EXECUTION_MODES = ['visual', 'background', 'free'] as const satisfies readonly ExecutionMode[];
export const PRESENTATION_STYLES = ['direct', 'didactic'] as const satisfies readonly PresentationStyle[];
export const PLANES = ['interface', 'provider'] as const satisfies readonly Plane[];
export const RISK_CLASSES = [
  'read',
  'write_reversible',
  'write_irreversible',
  'sensitive',
] as const satisfies readonly RiskClass[];
export const RUN_COMMANDS = [
  'pause',
  'resume',
  'cancel',
  'next',
  'approve',
  'deny',
  'set_style',
  'set_mode',
] as const satisfies readonly RunCommand[];
export const JOURNAL_ACTOR_KINDS = ['agent', 'user', 'system'] as const;

/* ───────── Outils internes ───────── */

/** @internal */
export type Rec = Record<string, unknown>;

/** @internal Réservé aux autres modules de validation du paquet. */
export function isPlainObject(v: unknown): v is Rec {
  if (v === null || typeof v !== 'object') return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

/**
 * Parcours borné d'une valeur : refuse la profondeur et le nombre de nœuds excessifs (valeurs
 * profondes ou cycliques), les clés interdites, et estime la taille (octets approximatifs).
 */
/** @internal Réservé aux autres modules de validation du paquet. */
export function inspectStructure(value: unknown, maxBytes: number, where: string): string | null {
  let size = 0;
  let nodes = 0;
  const stack: Array<[unknown, number, string]> = [[value, 0, where]];
  while (stack.length > 0) {
    const [v, depth, path] = stack.pop() as [unknown, number, string];
    if (++nodes > MAX_NODES) return `${where} : trop d'éléments (${MAX_NODES} au plus)`;
    if (depth > MAX_DEPTH) return `${where} : structure trop profonde (${MAX_DEPTH} niveaux au plus)`;
    if (typeof v === 'string') size += v.length;
    else if (typeof v === 'number' || typeof v === 'bigint') size += 8;
    else if (typeof v === 'boolean') size += 4;
    else if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) stack.push([v[i], depth + 1, `${path}[${i}]`]);
    } else if (v !== null && typeof v === 'object') {
      for (const k of Object.keys(v)) {
        if (FORBIDDEN_KEYS.includes(k)) return `${path} : clé interdite « ${k} »`;
        size += k.length;
        stack.push([(v as Rec)[k], depth + 1, `${path}.${k}`]);
      }
    }
    if (size > maxBytes) return `${where} : trop gros (${maxBytes} octets au plus)`;
  }
  return null;
}

/** @internal */
export const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;
/** @internal */
export const TYPE_NAME = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;
/** @internal */
export const CAPABILITY_ID = /^[a-z][a-z0-9_-]*(\.[a-z0-9_-]+)*$/;
/** @internal */
export const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;
/** @internal */
export const JWS_COMPACT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
/** @internal */
export const ID_CHARS = /^[\x21-\x7E]+$/;

const isInt = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;

/** @internal Réservé aux autres modules de validation du paquet. */
export function text(o: Rec, key: string, where: string, max: number, optional = false): string | null {
  const v = o[key];
  if (v === undefined && optional) return null;
  if (typeof v !== 'string' || v.length === 0) return `${where}.${key} : texte non vide attendu`;
  if (v.length > max) return `${where}.${key} : ${max} caractères au plus`;
  return null;
}

/** @internal Réservé aux autres modules de validation du paquet. */
export function id(o: Rec, key: string, where: string, limits: ValidationLimits, optional = false): string | null {
  const v = o[key];
  if (v === undefined && optional) return null;
  if (typeof v !== 'string' || v.length === 0) return `${where}.${key} : identifiant non vide attendu`;
  if (v.length > limits.maxIdLength) return `${where}.${key} : ${limits.maxIdLength} caractères au plus`;
  if (!ID_CHARS.test(v)) return `${where}.${key} : caractères ASCII visibles sans espace attendus`;
  return null;
}

/** @internal Réservé aux autres modules de validation du paquet. */
export function integer(o: Rec, key: string, where: string, min: number, max: number, optional = false): string | null {
  const v = o[key];
  if (v === undefined && optional) return null;
  return isInt(v, min, max) ? null : `${where}.${key} : entier entre ${min} et ${max} attendu`;
}

/** @internal Réservé aux autres modules de validation du paquet. */
export function bool(o: Rec, key: string, where: string): string | null {
  return typeof o[key] === 'boolean' ? null : `${where}.${key} : booléen attendu`;
}

/** @internal Réservé aux autres modules de validation du paquet. */
export function oneOf(o: Rec, key: string, where: string, allowed: readonly string[]): string | null {
  const v = o[key];
  return typeof v === 'string' && allowed.includes(v)
    ? null
    : `${where}.${key} : l'une de ${allowed.map((a) => `« ${a} »`).join(', ')} attendue`;
}

/** @internal Réservé aux autres modules de validation du paquet. */
export function object(o: Rec, key: string, where: string): string | null {
  return isPlainObject(o[key]) ? null : `${where}.${key} : objet attendu`;
}

/** @internal Réservé aux autres modules de validation du paquet. */
export function stringList(
  o: Rec,
  key: string,
  where: string,
  limits: ValidationLimits,
  optional = true,
): string | null {
  const v = o[key];
  if (v === undefined && optional) return null;
  if (!Array.isArray(v)) return `${where}.${key} : liste de textes attendue`;
  if (v.length > limits.maxArrayLength) return `${where}.${key} : ${limits.maxArrayLength} éléments au plus`;
  for (let i = 0; i < v.length; i++) {
    const item = v[i];
    if (typeof item !== 'string' || item.length === 0 || item.length > limits.maxShortTextLength) {
      return `${where}.${key}[${i}] : texte non vide de ${limits.maxShortTextLength} caractères au plus attendu`;
    }
  }
  return null;
}

/** @internal Réservé aux autres modules de validation du paquet. */
export function timestampIso(o: Rec, key: string, where: string): string | null {
  const v = o[key];
  if (typeof v !== 'string' || !ISO_8601.test(v) || Number.isNaN(Date.parse(v))) {
    return `${where}.${key} : date ISO 8601 attendue`;
  }
  return null;
}

/** Premier message d'erreur non nul. */
/** @internal Réservé aux autres modules de validation du paquet. */
export function firstError(...checks: Array<() => string | null>): string | null {
  for (const check of checks) {
    const e = check();
    if (e !== null) return e;
  }
  return null;
}

/** @internal Réservé aux autres modules de validation du paquet. */
export function limitsOf(partial?: Partial<ValidationLimits>): ValidationLimits {
  return { ...DEFAULT_VALIDATION_LIMITS, ...partial };
}

/** Valide l'enveloppe commune et vérifie le `type` attendu ; renvoie aussi le payload. */
function envelopeOf(
  value: unknown,
  expectedType: string,
  limits: ValidationLimits,
): { error: string } | { payload: Rec } {
  const e = validateEnvelope(value, limits);
  if (e !== null) return { error: e };
  const env = value as Rec;
  if (env.type !== expectedType) return { error: `enveloppe.type : « ${expectedType} » attendu` };
  return { payload: env.payload as Rec };
}

/* ───────── validateEnvelope ───────── */

/**
 * Valide l'enveloppe commune de tout message : `{ v, id, type, ts, replyTo?, payload }`.
 * Un `type` inconnu est accepté (compatibilité ascendante) ; c'est le répartiteur qui le traite.
 */
export function validateEnvelope(value: unknown, limitsOverride?: Partial<ValidationLimits>): string | null {
  const limits = limitsOf(limitsOverride);
  if (!isPlainObject(value)) return 'enveloppe : objet attendu';
  const structure = inspectStructure(value, limits.maxPayloadBytes, 'enveloppe');
  if (structure !== null) return structure;
  return firstError(
    () => integer(value, 'v', 'enveloppe', 1, 999),
    () => id(value, 'id', 'enveloppe', limits),
    () => {
      const t = value.type;
      if (typeof t !== 'string' || t.length === 0 || t.length > 64 || !TYPE_NAME.test(t)) {
        return 'enveloppe.type : nom de message attendu (minuscules, chiffres, « _ », séparés par « . », 64 caractères au plus)';
      }
      return null;
    },
    () => integer(value, 'ts', 'enveloppe', 0, Number.MAX_SAFE_INTEGER),
    () => id(value, 'replyTo', 'enveloppe', limits, true),
    () => object(value, 'payload', 'enveloppe'),
  );
}

/* ───────── validateToolCall ───────── */

/** Valide un message `tool.call` (ordre d'exécution du backend). Ne vérifie pas la signature (F2.4). */
export function validateToolCall(value: unknown, limitsOverride?: Partial<ValidationLimits>): string | null {
  const limits = limitsOf(limitsOverride);
  const r = envelopeOf(value, 'tool.call', limits);
  if ('error' in r) return r.error;
  const p = r.payload;
  const w = 'payload';
  return firstError(
    () => id(p, 'callId', w, limits),
    () => {
      const tool = p.tool;
      if (
        typeof tool !== 'string' ||
        tool.length === 0 ||
        tool.length > limits.maxIdLength ||
        !CAPABILITY_ID.test(tool)
      ) {
        return `${w}.tool : identifiant de capacité attendu (ex. « ui.click »)`;
      }
      return null;
    },
    () => object(p, 'arguments', w),
    () => integer(p, 'timeoutMs', w, 1, limits.maxTimeoutMs, true),
    () => id(p, 'runId', w, limits, true),
    () => id(p, 'actionId', w, limits, true),
    () => {
      const jws = p.jws;
      if (jws === undefined) return null;
      if (typeof jws !== 'string' || jws.length > limits.maxJwsLength || !JWS_COMPACT.test(jws)) {
        return `${w}.jws : signature JWS compacte attendue (trois segments base64url, ${limits.maxJwsLength} caractères au plus)`;
      }
      return null;
    },
  );
}

/* ───────── validateRunEvent ───────── */

function validateJournalEvent(event: unknown, where: string, limits: ValidationLimits): string | null {
  if (!isPlainObject(event)) return `${where} : objet attendu`;
  return firstError(
    () => id(event, 'eventId', where, limits),
    () => id(event, 'runId', where, limits),
    () => integer(event, 'seq', where, 1, Number.MAX_SAFE_INTEGER),
    () => timestampIso(event, 'ts', where),
    () => {
      const t = event.type;
      if (typeof t !== 'string' || t.length === 0 || t.length > 64 || !TYPE_NAME.test(t)) {
        return `${where}.type : nom d'événement attendu (ex. « action.announced »)`;
      }
      return null;
    },
    () => {
      const actor = event.actor;
      if (!isPlainObject(actor)) return `${where}.actor : objet attendu`;
      return firstError(
        () => oneOf(actor, 'kind', `${where}.actor`, JOURNAL_ACTOR_KINDS),
        () => id(actor, 'id', `${where}.actor`, limits),
      );
    },
    () => id(event, 'stepId', where, limits, true),
    () => id(event, 'actionId', where, limits, true),
    () => object(event, 'data', where),
    () => {
      const h = event.prevHash;
      return typeof h === 'string' && h.length <= limits.maxIdLength
        ? null
        : `${where}.prevHash : texte de ${limits.maxIdLength} caractères au plus attendu`;
    },
    () => integer(event, 'schemaVersion', where, 1, 1_000_000),
  );
}

/** Valide un message `run.event` : `{ runId, seq, ts, event }`, cohérent avec l'événement qu'il porte. */
export function validateRunEvent(value: unknown, limitsOverride?: Partial<ValidationLimits>): string | null {
  const limits = limitsOf(limitsOverride);
  const r = envelopeOf(value, 'run.event', limits);
  if ('error' in r) return r.error;
  const p = r.payload;
  const w = 'payload';
  return firstError(
    () => id(p, 'runId', w, limits),
    () => integer(p, 'seq', w, 1, Number.MAX_SAFE_INTEGER),
    () => timestampIso(p, 'ts', w),
    () => validateJournalEvent(p.event, `${w}.event`, limits),
    () => {
      const ev = p.event as Rec;
      if (ev.runId !== p.runId) return `${w}.event.runId : doit être égal à ${w}.runId`;
      if (ev.seq !== p.seq) return `${w}.event.seq : doit être égal à ${w}.seq`;
      return null;
    },
  );
}

/* ───────── validateRunControl ───────── */

/** Valide un message `run.control` : une commande de l'utilisateur sur un run (§17.4). */
export function validateRunControl(value: unknown, limitsOverride?: Partial<ValidationLimits>): string | null {
  const limits = limitsOf(limitsOverride);
  const r = envelopeOf(value, 'run.control', limits);
  if ('error' in r) return r.error;
  const p = r.payload;
  const w = 'payload';
  const base = firstError(
    () => id(p, 'runId', w, limits),
    () => oneOf(p, 'command', w, RUN_COMMANDS),
  );
  if (base !== null) return base;

  const command = p.command as RunCommand;
  const forbid = (key: string): string | null =>
    p[key] === undefined ? null : `${w}.${key} : interdit pour la commande « ${command} »`;

  switch (command) {
    case 'pause':
    case 'resume':
    case 'cancel':
    case 'next':
      return firstError(
        () => forbid('approvalId'),
        () => forbid('payload'),
      );
    case 'approve':
    case 'deny':
      return firstError(
        () => id(p, 'approvalId', w, limits),
        () => forbid('payload'),
      );
    case 'set_style':
    case 'set_mode': {
      const inner = p.payload;
      if (!isPlainObject(inner)) return `${w}.payload : objet attendu pour la commande « ${command} »`;
      return firstError(
        () => forbid('approvalId'),
        () =>
          command === 'set_style'
            ? oneOf(inner, 'style', `${w}.payload`, PRESENTATION_STYLES)
            : oneOf(inner, 'mode', `${w}.payload`, EXECUTION_MODES),
      );
    }
  }
}

/* ───────── validateCapabilityDescriptor ───────── */

function validateParametersSchema(schema: unknown, where: string, limits: ValidationLimits): string | null {
  if (!isPlainObject(schema)) return `${where} : objet attendu`;
  const structure = inspectStructure(schema, limits.maxSchemaBytes, where);
  if (structure !== null) return structure;
  if (schema.type !== 'object') return `${where}.type : « object » attendu (les paramètres forment un objet)`;
  if (schema.properties !== undefined && !isPlainObject(schema.properties)) {
    return `${where}.properties : objet attendu`;
  }
  if (schema.required !== undefined) {
    const req = schema.required;
    if (!Array.isArray(req) || req.some((k) => typeof k !== 'string' || k.length === 0)) {
      return `${where}.required : liste de noms attendue`;
    }
    if (isPlainObject(schema.properties)) {
      const missing = (req as string[]).find((k) => !Object.prototype.hasOwnProperty.call(schema.properties, k));
      if (missing !== undefined) return `${where}.required : « ${missing} » absent de ${where}.properties`;
    }
  }
  return null;
}

/**
 * Valide un descripteur de capacité (`CapabilityDescriptor`, annexe A).
 *
 * Forme de `parameters` (fixée ici, §12.2) : JSON Schema dont la racine est `type: 'object'`.
 * Un descripteur du plan `interface` ne porte que `requiredPrivileges`, un du plan `provider` que
 * `requiredPermissions`. `visualEquivalent` absent ou `null` = aucun équivalent à l'écran (§8.4, annexe B).
 */
export function validateCapabilityDescriptor(
  value: unknown,
  limitsOverride?: Partial<ValidationLimits>,
): string | null {
  const limits = limitsOf(limitsOverride);
  const w = 'descripteur';
  if (!isPlainObject(value)) return `${w} : objet attendu`;
  const structure = inspectStructure(value, limits.maxPayloadBytes, w);
  if (structure !== null) return structure;
  return firstError(
    () => {
      const v = value.id;
      return typeof v === 'string' && v.length > 0 && v.length <= limits.maxIdLength && CAPABILITY_ID.test(v)
        ? null
        : `${w}.id : identifiant de capacité attendu (ex. « ui.click »)`;
    },
    () => text(value, 'title', w, limits.maxShortTextLength),
    () => text(value, 'description', w, limits.maxTextLength),
    () => oneOf(value, 'plane', w, PLANES),
    () => oneOf(value, 'riskClass', w, RISK_CLASSES),
    () => validateParametersSchema(value.parameters, `${w}.parameters`, limits),
    () => {
      if (value.result === undefined) return null;
      if (!isPlainObject(value.result)) return `${w}.result : objet attendu`;
      return inspectStructure(value.result, limits.maxSchemaBytes, `${w}.result`);
    },
    () => stringList(value, 'requiredPrivileges', w, limits),
    () => stringList(value, 'requiredPermissions', w, limits),
    () => {
      if (value.plane === 'interface' && value.requiredPermissions !== undefined) {
        return `${w}.requiredPermissions : interdit pour le plan « interface » (utiliser requiredPrivileges)`;
      }
      if (value.plane === 'provider' && value.requiredPrivileges !== undefined) {
        return `${w}.requiredPrivileges : interdit pour le plan « provider » (utiliser requiredPermissions)`;
      }
      return null;
    },
    () => {
      const ve = value.visualEquivalent;
      if (ve === undefined || ve === null) return null;
      if (!isPlainObject(ve)) return `${w}.visualEquivalent : objet, null ou absent attendu`;
      return firstError(
        () => text(ve, 'route', `${w}.visualEquivalent`, limits.maxShortTextLength),
        () => text(ve, 'form', `${w}.visualEquivalent`, limits.maxShortTextLength, true),
      );
    },
    () => bool(value, 'idempotent', w),
    () => bool(value, 'supportsDryRun', w),
    () => integer(value, 'timeoutMs', w, 1, limits.maxTimeoutMs),
    () => text(value, 'owner', w, limits.maxShortTextLength),
    () => {
      const v = value.version;
      return typeof v === 'string' && v.length <= 64 && SEMVER.test(v)
        ? null
        : `${w}.version : version « majeure.mineure.correctif » attendue (ex. « 1.2.0 »)`;
    },
    () => {
      const d = value.deprecated;
      if (d === undefined) return null;
      if (!isPlainObject(d)) return `${w}.deprecated : objet attendu`;
      return firstError(
        () => text(d, 'since', `${w}.deprecated`, 64),
        () => text(d, 'removeAfter', `${w}.deprecated`, 64),
      );
    },
    () => stringList(value, 'sensitiveParams', w, limits),
  );
}
