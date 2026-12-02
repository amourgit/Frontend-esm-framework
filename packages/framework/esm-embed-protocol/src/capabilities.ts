import { isPlainObject } from './guards.js';
import type { CapabilityId } from './types.js';
import { EmbedError } from './errors.js';

/** Retourne un message d'erreur, ou `null` si les arguments sont valides. */
export type Validator = (args: unknown[]) => string | null;

export interface MethodDescriptor {
  validate: Validator;
  /** `app-to-host` (défaut) ou `host-to-app` (rappel : l'hôte appelle l'app). */
  direction?: 'app-to-host' | 'host-to-app';
}

export interface CapabilityDescriptor {
  id: CapabilityId;
  /** Version majeure de la capacité. */
  version: number;
  /** Accordée sans approbation explicite (lecture sans risque). */
  defaultGrant: boolean;
  methods: Record<string, MethodDescriptor>;
  /** Événements nommés ; si `dynamicEvents`, tout nom d'événement est un sujet filtré par le grant. */
  events: readonly string[];
  dynamicEvents?: boolean;
  /** Clés de configuration de grant qui sont des listes, avec leur mode de comparaison. */
  listKeys: Record<string, 'exact' | 'pattern' | 'slot'>;
  /** Valeur d'une liste quand ni l'app ni l'opérateur n'en fixent. */
  listDefaults: Record<string, readonly string[]>;
}

/* ───────── Aides de validation ───────── */

const none: Validator = (a) => (a.length === 0 ? null : 'aucun argument attendu');
const str = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max;

const oneString =
  (max: number): Validator =>
  (a) =>
    a.length === 1 && str(a[0], max) ? null : `un argument texte (≤ ${max}) attendu`;

/** Chemin interne d'une app : `/…`, sans `//`, sans schéma, sans espace ni caractère de contrôle, ≤ 2000. */
export function isInternalPath(p: unknown): p is string {
  if (typeof p !== 'string' || p.length === 0 || p.length > 2000) return false;
  if (p[0] !== '/' || p[1] === '/' || p[1] === '\\') return false;
  // eslint-disable-next-line no-control-regex
  return !/[\s\u0000-\u001f\u007f\\]/.test(p) && !/^\/[a-z][a-z0-9+.-]*:/i.test(p);
}

const SLOT_RE = /^[a-z0-9][a-z0-9-]{0,99}$/;
export const isSlotName = (s: unknown): s is string => typeof s === 'string' && SLOT_RE.test(s);
const TOPIC_RE = /^[a-z0-9][a-z0-9._-]{0,127}$/;
export const isTopic = (t: unknown): t is string => typeof t === 'string' && TOPIC_RE.test(t);

const objectArg = (a: unknown[], check: (o: Record<string, unknown>) => string | null, optional = false): string | null => {
  if (a.length === 0 && optional) return null;
  if (a.length !== 1 || !isPlainObject(a[0])) return 'un objet est attendu';
  return check(a[0]);
};

const hasSpaceOrControl = (v: string): boolean => {
  for (let i = 0; i < v.length; i++) if (v.charCodeAt(i) <= 0x20 || /\s/.test(v[i]!)) return true;
  return false;
};

/** Options de navigation (cahier §7.2) : validées à l'identique côté hôte et côté client. */
export function validateNavigateOptions(o: unknown): string | null {
  if (o === undefined) return null;
  if (!isPlainObject(o)) return 'options : objet attendu';
  if (o.replace !== undefined && typeof o.replace !== 'boolean') return 'replace : booléen attendu';
  if (o.target !== undefined && o.target !== 'self' && o.target !== 'newTab') return "target : 'self' | 'newTab'";
  if (o.relativeTo !== undefined && o.relativeTo !== 'shell' && o.relativeTo !== 'app') return "relativeTo : 'shell' | 'app'";
  if (o.hash !== undefined && !(typeof o.hash === 'string' && o.hash.length <= 200 && !hasSpaceOrControl(o.hash))) return 'hash : texte ≤ 200 sans espace attendu';
  if (o.query !== undefined) {
    if (!isPlainObject(o.query)) return 'query : objet attendu';
    const entries = Object.entries(o.query);
    if (entries.length > 50) return 'query : ≤ 50 paramètres';
    for (const [k, v] of entries) {
      if (!/^[A-Za-z0-9_.\-[\]]{1,64}$/.test(k)) return `query : clé invalide « ${k.slice(0, 20)} »`;
      if (!(v === null || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 500))) return `query.${k} : texte ≤ 500, nombre, booléen ou null`;
    }
  }
  return null;
}

const LOCALE_TAG_RE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,4}$/;
export const isLocaleTag = (t: unknown): t is string => typeof t === 'string' && LOCALE_TAG_RE.test(t);

/**
 * Chaîne de repli d'une langue (spec §11) : `fr-GA` → `['fr-GA', 'fr', 'en']`. Pure et déterministe.
 * `supported` (le `locales` du manifeste) restreint la chaîne aux langues que l'app gère (exactes ou par préfixe) ;
 * si aucune ne correspond, la chaîne complète est rendue telle quelle plutôt que vide.
 */
export function buildFallbackChain(tag: string, opts: { supported?: string[]; default?: string } = {}): string[] {
  if (!isLocaleTag(tag)) return [opts.default ?? 'en'];
  const parts = tag.split('-');
  const chain: string[] = [];
  for (let n = parts.length; n >= 1; n--) chain.push(parts.slice(0, n).join('-'));
  const def = opts.default ?? 'en';
  if (!chain.some((c) => c.toLowerCase() === def.toLowerCase())) chain.push(def);
  if (!opts.supported?.length) return chain;
  const sup = opts.supported.map((x) => x.toLowerCase());
  const kept = chain.filter((c) => sup.some((x) => x === c.toLowerCase() || x.startsWith(`${c.toLowerCase()}-`)));
  return kept.length ? kept : chain;
}

const MODULE_REF = /^[@A-Za-z0-9][A-Za-z0-9._@/:-]{0,99}$/;
const CORRELATION_RE = /^[A-Za-z0-9._:-]{1,100}$/;

/** Options de publication (B6) : `to` = nom de module cible ou `shell` ; validées à l'identique côté hôte et côté client. */
export function validatePublishOptions(o: unknown): string | null {
  if (!isPlainObject(o)) return 'options : objet attendu';
  if (o.to !== undefined && !(typeof o.to === 'string' && MODULE_REF.test(o.to))) return 'to : nom de module ou « shell » attendu';
  if (o.correlationId !== undefined && !(typeof o.correlationId === 'string' && CORRELATION_RE.test(o.correlationId))) return 'correlationId : [A-Za-z0-9._:-]{1,100} attendu';
  if (o.v !== undefined && !(typeof o.v === 'number' && Number.isInteger(o.v) && o.v >= 1 && o.v <= 1000)) return 'v : entier 1..1000 attendu';
  for (const k of Object.keys(o)) if (k !== 'to' && k !== 'correlationId' && k !== 'v') return `option inconnue : ${k.slice(0, 20)}`;
  return null;
}

const INTENT_SLUG = /^[a-z0-9]+(-[a-z0-9]+)+$/;

const KINDS = ['info', 'success', 'warning', 'error'];
const LEVELS = ['debug', 'info', 'warn', 'error'];
const HEALTH = ['ok', 'degraded', 'failing'];

const m = (validate: Validator, direction?: MethodDescriptor['direction']): MethodDescriptor => ({ validate, direction });

/**
 * Catalogue des capacités v1 (doc 17 §5). Toute capacité hors catalogue est refusée.
 *
 * RÈGLE D'OR (doc 17 §2) : le SDK ne transporte que ce dont le Core est LUI-MÊME la source (état d'interface et services propres
 * du Core). Identité/session, droits, thème et appels API viennent de leurs sources (Keycloak, backends, source de thème) :
 * une app embarquée les obtient directement, jamais relayés par le Core (voir `REMOVED_CAPABILITIES`).
 */
export const CAPABILITIES: Readonly<Record<CapabilityId, CapabilityDescriptor>> = Object.freeze({
  tenant: { id: 'tenant', version: 1, defaultGrant: true, methods: { get: m(none) }, events: ['change'], listKeys: {}, listDefaults: {} },
  locale: {
    id: 'locale',
    version: 1,
    defaultGrant: true,
    methods: {
      get: m(none),
      // `set` (B8) est une DEMANDE : le Shell reste la source de la langue active ; exige `write: true` dans le grant approuvé.
      set: m((a) => (a.length === 1 && isLocaleTag(a[0]) ? null : 'étiquette BCP 47 attendue (ex. fr-GA)')),
      fallbackChain: m(none),
    },
    events: ['change'],
    listKeys: {},
    listDefaults: {},
  },
  navigation: {
    id: 'navigation',
    version: 1,
    defaultGrant: true,
    methods: {
      report: m((a) => {
        if (a.length < 1 || a.length > 2 || !isInternalPath(a[0])) return 'chemin interne attendu';
        if (a[1] === undefined) return null;
        const o = a[1];
        if (!isPlainObject(o)) return 'options : objet attendu';
        if (o.replace !== undefined && typeof o.replace !== 'boolean') return 'replace : booléen attendu';
        if (o.title !== undefined && !str(o.title, 300)) return 'title : texte ≤ 300 attendu';
        return null;
      }),
      navigate: m((a) => {
        if (a.length < 1 || a.length > 2 || !isInternalPath(a[0])) return 'chemin interne attendu';
        return validateNavigateOptions(a[1]);
      }),
      // Lecture et gardes (B4) — servies seulement si le Shell les fournit ; sinon `UNKNOWN_METHOD` (hôte plus ancien).
      current: m(none),
      exists: m((a) => (a.length === 1 && isInternalPath(a[0]) ? null : 'chemin interne attendu')),
      back: m((a) => (a.length <= 1 ? null : 'au plus un argument (résultat) attendu')),
      canGoBack: m(none),
      intent: m((a) => {
        if (a.length < 1 || a.length > 3 || typeof a[0] !== 'string' || !INTENT_SLUG.test(a[0]) || a[0].length > 100) return "slug « objet-action » attendu";
        if (a[1] !== undefined && !isPlainObject(a[1])) return 'params : objet attendu';
        if (a[1] !== undefined && JSON.stringify(a[1]).length > 8 * 1024) return 'params : ≤ 8 Ko';
        return validateNavigateOptions(a[2]);
      }),
      // Contrat « page introuvable » : l'app signale qu'elle ne connaît pas `path` (omis = la page courante) ; le Shell
      // affiche SA page 404 à la place de celle de l'app (voir doc 17, « Pages introuvables »).
      notFound: m((a) => (a.length === 0 || (a.length === 1 && (a[0] === undefined || isInternalPath(a[0]))) ? null : 'chemin interne attendu (ou aucun)')),
      setTitle: m(oneString(300)),
      resize: m((a) => (a.length === 1 && typeof a[0] === 'number' && Number.isFinite(a[0]) && a[0] >= 0 && a[0] <= 100_000 ? null : 'hauteur (0 à 100000) attendue')),
    },
    events: ['goto'],
    listKeys: {},
    listDefaults: {},
  },
  events: {
    id: 'events',
    version: 1,
    defaultGrant: false,
    methods: {
      // `publish(topic, payload?, options?)` : un 2e argument `undefined` reste permis (payload absent), `options` n'est lu que s'il est fourni.
      publish: m((a) => {
        if (a.length < 1 || a.length > 3 || !isTopic(a[0])) return 'sujet attendu (minuscules, chiffres, . _ -)';
        return a.length === 3 ? validatePublishOptions(a[2]) : null;
      }),
    },
    events: [],
    dynamicEvents: true,
    listKeys: { publish: 'pattern', subscribe: 'pattern' },
    listDefaults: { publish: [], subscribe: [] },
  },
  notifications: {
    id: 'notifications',
    version: 1,
    defaultGrant: false,
    methods: {
      show: m((a) =>
        objectArg(a, (o) => {
          if (!KINDS.includes(o.kind as string)) return 'kind invalide';
          if (o.id !== undefined && !(typeof o.id === 'string' && /^[A-Za-z0-9._:-]{1,100}$/.test(o.id))) return 'id : [A-Za-z0-9._:-], ≤ 100';
          if (!str(o.title, 200)) return 'title : texte ≤ 200 attendu';
          if (o.subtitle !== undefined && !str(o.subtitle, 500)) return 'subtitle : texte ≤ 500 attendu';
          if (o.timeoutMs !== undefined && !(typeof o.timeoutMs === 'number' && o.timeoutMs >= 0 && o.timeoutMs <= 60_000)) return 'timeoutMs : 0 à 60000';
          // `action` (B7) ne déclenche aucun code : le Shell publie `topic` sur le bus d'événements, que l'app écoute.
          if (o.action !== undefined) {
            if (!isPlainObject(o.action)) return 'action : objet attendu';
            if (!str(o.action.label, 100)) return 'action.label : texte ≤ 100 attendu';
            if (!isTopic(o.action.topic)) return 'action.topic : sujet attendu (minuscules, chiffres, . _ -)';
            for (const k of Object.keys(o.action)) if (k !== 'label' && k !== 'topic') return `action : champ inconnu « ${k.slice(0, 20)} »`;
          }
          return null;
        }),
      ),
      // Fermeture anticipée d'un toast de cette app (B7) ; sans effet sur un id inconnu.
      dismiss: m((a) => (a.length === 1 && typeof a[0] === 'string' && /^[A-Za-z0-9._:-]{1,100}$/.test(a[0]) ? null : 'id : [A-Za-z0-9._:-], ≤ 100')),
    },
    // `closed` : `{ id, reason }` quand un toast se ferme (user | timeout | api | deduplicated).
    events: ['closed'],
    listKeys: {},
    listDefaults: {},
  },
  dialogs: {
    id: 'dialogs',
    version: 1,
    defaultGrant: false,
    methods: {
      confirm: m((a) =>
        objectArg(a, (o) => {
          if (!str(o.title, 200) || !str(o.message, 2000)) return 'title et message attendus';
          if (o.danger !== undefined && typeof o.danger !== 'boolean') return 'danger : booléen attendu';
          return null;
        }),
      ),
      // `alert` (B7) : information à acquitter, sans choix. Pas de `prompt` : le Shell n'affiche aucun champ de saisie pour une app.
      alert: m((a) =>
        objectArg(a, (o) => {
          if (!str(o.title, 200) || !str(o.message, 2000)) return 'title et message attendus';
          for (const k of Object.keys(o)) if (k !== 'title' && k !== 'message') return `champ inconnu « ${k.slice(0, 20)} »`;
          return null;
        }),
      ),
    },
    events: [],
    listKeys: {},
    listDefaults: {},
  },
  flags: {
    id: 'flags',
    version: 1,
    defaultGrant: false,
    methods: { isEnabled: m(oneString(200)) },
    events: ['change'],
    listKeys: { names: 'exact' },
    listDefaults: { names: [] },
  },
  // `environment` (B8, D-09) : liste de clés FERMÉE et minimale — `{ name, appBaseUrl }`, rien d'autre sur l'infrastructure.
  config: { id: 'config', version: 1, defaultGrant: true, methods: { get: m(none), environment: m(none) }, events: ['change'], listKeys: {}, listDefaults: {} },
  telemetry: {
    id: 'telemetry',
    version: 1,
    defaultGrant: true,
    methods: {
      log: m((a) => (a.length >= 2 && a.length <= 3 && LEVELS.includes(a[0] as string) && str(a[1], 2000) && (a[2] === undefined || isPlainObject(a[2])) ? null : 'log(level, message, ctx?)')),
      metric: m((a) => (a.length >= 2 && a.length <= 3 && str(a[0], 100) && typeof a[1] === 'number' && Number.isFinite(a[1]) && (a[2] === undefined || isPlainObject(a[2])) ? null : 'metric(name, value, tags?)')),
      // B9 — erreur structurée (message ≤ 2000, pile ≤ 4096 tronquées côté client ET hôte), mesure d'une opération, état de santé.
      error: m((a) => {
        const e = a[0];
        if (a.length < 1 || a.length > 2 || !isPlainObject(e)) return 'error({ name, message, stack? }, ctx?)';
        if (!str(e.name, 100) || typeof e.message !== 'string' || e.message.length > 2000) return 'error : name ≤ 100 et message ≤ 2000 attendus';
        if (e.stack !== undefined && !(typeof e.stack === 'string' && e.stack.length <= 4096)) return 'error.stack : texte ≤ 4096 attendu';
        return a[1] === undefined || isPlainObject(a[1]) ? null : 'ctx : objet attendu';
      }),
      trace: m((a) => (a.length >= 3 && a.length <= 4 && str(a[0], 100) && typeof a[1] === 'number' && Number.isFinite(a[1]) && a[1] >= 0 && typeof a[2] === 'boolean' && (a[3] === undefined || isPlainObject(a[3])) ? null : 'trace(name, durationMs, ok, ctx?)')),
      health: m((a) => (a.length >= 1 && a.length <= 2 && HEALTH.includes(a[0] as string) && (a[1] === undefined || (typeof a[1] === 'string' && a[1].length <= 500)) ? null : "health('ok' | 'degraded' | 'failing', detail ≤ 500?)")),
    },
    events: [],
    listKeys: {},
    listDefaults: {},
  },
  extensions: {
    id: 'extensions',
    version: 1,
    defaultGrant: false,
    methods: {
      // Découverte : métadonnées des extensions attachées à un slot du Core (filtrées par les privilèges de l'utilisateur côté Core).
      list: m((a) => (a.length === 1 && isSlotName(a[0]) ? null : 'nom de slot attendu (minuscules, chiffres, tirets)')),
    },
    events: [],
    dynamicEvents: true,
    // `discover` : slots dont l'app peut LIRE les extensions ; `contribute` : slots où l'app peut AJOUTER ses composants (approbation opérateur).
    listKeys: { discover: 'slot', contribute: 'slot' },
    listDefaults: { discover: [], contribute: [] },
  },
  lifecycle: {
    id: 'lifecycle',
    version: 1,
    defaultGrant: true,
    methods: { ready: m(none), canLeave: m(none, 'host-to-app'), closing: m(none, 'host-to-app') },
    events: ['visibility', 'focus'],
    listKeys: {},
    listDefaults: {},
  },
});

export const CAPABILITY_IDS = Object.keys(CAPABILITIES) as CapabilityId[];

export function getCapability(id: string): CapabilityDescriptor | undefined {
  return Object.prototype.hasOwnProperty.call(CAPABILITIES, id) ? CAPABILITIES[id as CapabilityId] : undefined;
}

/** Valide les arguments d'un appel `cap.method` ; `null` = valide. */
export function validateCall(cap: string, method: string, args: unknown[], direction: 'app-to-host' | 'host-to-app' = 'app-to-host'): string | null {
  const d = getCapability(cap);
  if (!d) return `capacité inconnue : ${cap}`;
  const md = Object.prototype.hasOwnProperty.call(d.methods, method) ? d.methods[method] : undefined;
  if (!md) return `méthode inconnue : ${cap}.${method}`;
  if ((md.direction ?? 'app-to-host') !== direction) return `sens interdit pour ${cap}.${method}`;
  return md.validate(args);
}

/**
 * Capacités volontairement ABSENTES du SDK, avec la raison et la voie à suivre. Demandées dans un manifeste, elles sont
 * rejetées avec ce message (au lieu d'un « capacité inconnue » sans explication).
 */
export const REMOVED_CAPABILITIES: Readonly<Record<string, string>> = Object.freeze({
  session: "l'identité ne vient pas du Core : l'app obtient son jeton auprès de Keycloak (OIDC)",
  auth: "l'authentification ne vient pas du Core : l'app obtient son jeton auprès de Keycloak (OIDC)",
  permissions: "les droits sont portés par le jeton et le backend de l'app, pas par le Core",
  theme: "le thème vient de sa source (service de thèmes), pas du Core",
  api: "l'app appelle ses backends avec son propre jeton Keycloak ; le Core ne relaie pas d'appels authentifiés",
});

/**
 * Construit un href INTERNE (`/chemin?x=1#h`) sans aucun échange : pur, partagé par le client et le runtime autonome.
 * Les paramètres `null` sont omis ; ceux déjà présents dans `path` sont conservés sauf s'ils sont redéfinis par `query`.
 */
export function buildInternalHref(path: string, options?: { query?: Record<string, string | number | boolean | null>; hash?: string }): string {
  if (!isInternalPath(path)) throw new EmbedError('INVALID_ARGS', 'link : chemin interne attendu');
  const invalid = validateNavigateOptions(options);
  if (invalid) throw new EmbedError('INVALID_ARGS', `link : ${invalid}`);
  const hashIdx = path.indexOf('#');
  const noHash = hashIdx === -1 ? path : path.slice(0, hashIdx);
  const pathHash = hashIdx === -1 ? '' : path.slice(hashIdx);
  const qIdx = noHash.indexOf('?');
  const base = qIdx === -1 ? noHash : noHash.slice(0, qIdx);
  const params = new URLSearchParams(qIdx === -1 ? '' : noHash.slice(qIdx + 1));
  for (const [k, v] of Object.entries(options?.query ?? {})) {
    if (v === null) params.delete(k);
    else params.set(k, String(v));
  }
  const qs = params.toString();
  const h = options?.hash ? (options.hash.startsWith('#') ? options.hash : `#${options.hash}`) : pathHash;
  return base + (qs ? `?${qs}` : '') + h;
}
