import { CAPABILITIES, CAPABILITY_IDS, REMOVED_CAPABILITIES, getCapability, isInternalPath, isSlotName } from './capabilities.js';
import { isPlainObject } from './guards.js';
import { validateIframeRights, type ApprovedIframe } from './iframe.js';
import { patternCovers, slotCovers } from './patterns.js';
import { isSensitiveParam } from './sensitive-params.js';
import type { CapabilityId, EmbedExtensionDecl, EmbedManifest, EmbedTechnology, GrantConfig, NavigationMode } from './types.js';

const NAME_RE = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;
const ROUTE_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const VERSION_RE = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
const TECHS: EmbedTechnology[] = ['nextjs', 'react', 'vue', 'angular', 'svelte', 'vanilla', 'static', 'other'];
const INTEGRATIONS = ['embedded', 'native', 'webcomponent'];
const V2_ONLY = ['description', 'publisher', 'integration', 'entry', 'sdk', 'provides', 'configSchema', 'locales', 'auth'] as const;
const INTENT_RE = /^[a-z0-9]+(-[a-z0-9]+)+$/;
const LOCALE_RE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const SDK_RANGE_RE = /^(\^|~|>=|<=|>|<)?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$|^\*$/;
/** Nom de paramètre de requête d'un intent : court, sans caractère de séparation d'URL. */
const QUERY_PARAM_RE = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const MODES: NavigationMode[] = ['none', 'history', 'hash'];

export interface ManifestOptions {
  /** Autorise `http://localhost` / `http://127.0.0.1` (développement uniquement). */
  allowInsecureLocalhost?: boolean;
}

export type ManifestResult = { ok: true; manifest: EmbedManifest } | { ok: false; errors: string[] };

function validUrl(u: unknown, opts: ManifestOptions): boolean {
  if (typeof u !== 'string' || u.length > 2000) return false;
  try {
    const url = new URL(u);
    if (url.username || url.password) return false;
    if (url.protocol === 'https:') return true;
    return !!opts.allowInsecureLocalhost && url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}

/** Valide la déclaration `egen-config.json` publiée par l'app (doc 17 §7). */
export function validateManifest(input: unknown, opts: ManifestOptions = {}): ManifestResult {
  const errors: string[] = [];
  if (!isPlainObject(input)) return { ok: false, errors: ['le manifeste doit être un objet'] };
  const m = input;
  if (m.manifestVersion !== 1 && m.manifestVersion !== 2) errors.push('manifestVersion : 1 ou 2 attendu');
  if (typeof m.name !== 'string' || !NAME_RE.test(m.name) || m.name.length > 214) errors.push('name : nom de paquet valide attendu');
  if (typeof m.version !== 'string' || !VERSION_RE.test(m.version)) errors.push('version : semver attendu');
  if (typeof m.title !== 'string' || !m.title.trim() || m.title.length > 100) errors.push('title : texte non vide ≤ 100 attendu');
  if (!validUrl(m.url, opts)) errors.push('url : https attendue (sans identifiants)');
  if (typeof m.route !== 'string' || !ROUTE_RE.test(m.route)) errors.push('route : minuscules, chiffres et tirets (≤ 64)');
  if (!TECHS.includes(m.technology as EmbedTechnology)) errors.push(`technology : ${TECHS.join(' | ')}`);

  const nav = m.navigation;
  if (!isPlainObject(nav) || !MODES.includes(nav.mode as NavigationMode)) errors.push(`navigation.mode : ${MODES.join(' | ')}`);
  else {
    if (nav.basePath !== undefined && !(typeof nav.basePath === 'string' && nav.basePath.startsWith('/') && !nav.basePath.startsWith('//'))) errors.push('navigation.basePath : chemin commençant par « / »');
    if (nav.sensitiveParams !== undefined && !(Array.isArray(nav.sensitiveParams) && nav.sensitiveParams.every((s) => typeof s === 'string' && s.length <= 64))) errors.push('navigation.sensitiveParams : tableau de textes');
  }

  if (m.placement !== undefined) {
    const p = m.placement;
    if (!isPlainObject(p) || (p.rail !== undefined && !['left', 'right', 'bottom'].includes(p.rail as string))) errors.push('placement.rail : left | right | bottom');
  }

  const caps = m.capabilities;
  if (!isPlainObject(caps)) errors.push('capabilities : objet attendu');
  else
    for (const [id, cfg] of Object.entries(caps)) {
      if (Object.prototype.hasOwnProperty.call(REMOVED_CAPABILITIES, id)) errors.push(`capabilities.${id} : capacité absente du SDK — ${REMOVED_CAPABILITIES[id]} (docs/integration-apps/17 §2)`);
      else if (!getCapability(id)) errors.push(`capabilities.${id} : capacité inconnue`);
      else if (!isPlainObject(cfg)) errors.push(`capabilities.${id} : objet attendu`);
    }

  errors.push(...validateIframeRights(m.iframe));
  if (m.config !== undefined) errors.push(...validateConfig(m.config));

  if (m.extensions !== undefined) errors.push(...validateExtensionDecls(m.extensions, typeof m.url === 'string' ? m.url : undefined));

  errors.push(...validateV2Fields(m, opts));

  return errors.length ? { ok: false, errors } : { ok: true, manifest: input as unknown as EmbedManifest };
}

/** Champs additifs de la v2 : refusés en v1 (pas d'usage silencieux), validés en v2. */
function validateV2Fields(m: Record<string, unknown>, opts: ManifestOptions): string[] {
  const errors: string[] = [];
  if (m.manifestVersion !== 2) {
    for (const k of V2_ONLY) if (m[k] !== undefined) errors.push(`${k} : champ réservé à manifestVersion 2`);
    return errors;
  }
  if (m.description !== undefined && !(typeof m.description === 'string' && m.description.length <= 500)) errors.push('description : texte ≤ 500 attendu');
  if (m.publisher !== undefined) {
    const p = m.publisher;
    if (!isPlainObject(p) || typeof p.name !== 'string' || !p.name.trim() || p.name.length > 100) errors.push('publisher.name : texte non vide ≤ 100 attendu');
    else if (p.url !== undefined && !validUrl(p.url, opts)) errors.push('publisher.url : https attendue');
  }
  if (m.integration !== undefined && !INTEGRATIONS.includes(m.integration as string)) errors.push(`integration : ${INTEGRATIONS.join(' | ')}`);
  if (m.entry !== undefined && !isInternalPath(m.entry)) errors.push('entry : chemin interne attendu');
  if (m.sdk !== undefined && !(isPlainObject(m.sdk) && typeof m.sdk.range === 'string' && SDK_RANGE_RE.test(m.sdk.range))) errors.push('sdk.range : contrainte semver attendue (ex. ^0.8.0)');
  if (m.provides !== undefined) {
    if (!Array.isArray(m.provides) || m.provides.length > 50) errors.push('provides : tableau (≤ 50) attendu');
    else {
      const seen = new Set<string>();
      m.provides.forEach((it, i) => {
        if (!isPlainObject(it) || typeof it.intent !== 'string' || !INTENT_RE.test(it.intent) || it.intent.length > 100) errors.push(`provides[${i}].intent : « objet-action » attendu (minuscules, chiffres, tirets)`);
        else if (seen.has(it.intent)) errors.push(`provides[${i}].intent : doublon « ${it.intent} »`);
        else seen.add(it.intent);
        if (!isPlainObject(it) || !isInternalPath(it.path)) errors.push(`provides[${i}].path : chemin interne attendu`);
        if (isPlainObject(it) && it.query !== undefined) errors.push(...checkIntentQuery(it.query, `provides[${i}].query`, typeof it.path === 'string' ? it.path : '', m.navigation));
      });
    }
  }
  if (m.configSchema !== undefined) {
    if (!isPlainObject(m.configSchema)) errors.push('configSchema : objet attendu');
    else if (JSON.stringify(m.configSchema).length > 8 * 1024) errors.push('configSchema : ≤ 8 Ko');
  }
  if (m.locales !== undefined && !(Array.isArray(m.locales) && m.locales.length <= 50 && m.locales.every((l) => typeof l === 'string' && LOCALE_RE.test(l)))) errors.push('locales : tableau de codes BCP 47');
  if (m.auth !== undefined) {
    const a = m.auth;
    if (!isPlainObject(a)) errors.push('auth : objet attendu');
    else {
      for (const k of Object.keys(a)) if (k !== 'silentSso') errors.push(`auth.${k} : champ inconnu`);
      // Chemin interne (query admise : `?prompt=none`) — jamais d'URL absolue ni d'autre origine.
      if (a.silentSso !== undefined && !isInternalPath(a.silentSso)) errors.push('auth.silentSso : chemin interne attendu (ex. /oauth/openid/login?prompt=none)');
    }
  }
  return errors;
}

/**
 * `provides[].query` : liste fermée (≤ 20) de noms de paramètres de requête, sans doublon (casse ignorée), sans paramètre sensible
 * (liste par défaut + `navigation.sensitiveParams` de l'app : ils seraient de toute façon retirés de l'adresse) et sans nom déjà
 * utilisé comme `:nom` dans le chemin.
 */
function checkIntentQuery(query: unknown, at: string, path: string, navigation: unknown): string[] {
  if (!Array.isArray(query) || query.length > 20) return [`${at} : tableau de noms (≤ 20) attendu`];
  const errors: string[] = [];
  const extra = isPlainObject(navigation) && Array.isArray(navigation.sensitiveParams) ? navigation.sensitiveParams.filter((x): x is string => typeof x === 'string') : [];
  const inPath = new Set([...path.matchAll(/:([A-Za-z_][A-Za-z0-9_]*)/g)].map((m) => m[1]!.toLowerCase()));
  const seen = new Set<string>();
  query.forEach((name, j) => {
    const here = `${at}[${j}]`;
    if (typeof name !== 'string' || !QUERY_PARAM_RE.test(name)) errors.push(`${here} : nom de paramètre attendu (lettre puis lettres, chiffres, _ . -, ≤ 64)`);
    else if (isSensitiveParam(name, extra)) errors.push(`${here} : « ${name} » est un paramètre sensible, jamais transporté dans une adresse`);
    else if (inPath.has(name.toLowerCase())) errors.push(`${here} : « ${name} » est déjà un paramètre du chemin`);
    else if (seen.has(name.toLowerCase())) errors.push(`${here} : doublon « ${name} »`);
    else seen.add(name.toLowerCase());
  });
  return errors;
}

/* ───────── Grants effectifs : demandé ∩ approuvé ───────── */

/** Plafond approuvé par l'opérateur : une entrée par capacité (`false` = interdite) + les droits de l'iframe (`iframe`). */
export type ApprovedGrants = Partial<Record<CapabilityId, GrantConfig | false>> & { iframe?: ApprovedIframe };
export type EffectiveGrants = Partial<Record<CapabilityId, GrantConfig>>;

const strings = (v: unknown): string[] | undefined => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : undefined);

function intersect(requested: string[], ceiling: string[], mode: 'exact' | 'pattern' | 'slot'): string[] {
  if (mode === 'exact') return requested.filter((r) => ceiling.includes(r));
  if (mode === 'slot') return requested.filter((r) => ceiling.some((c) => slotCovers(c, r)));
  return requested.filter((r) => ceiling.some((c) => patternCovers(c, r)));
}

/**
 * Calcule les grants effectifs.
 * - `approved` (opérateur) est le **plafond**. `false` interdit la capacité.
 * - `requested` (manifeste) est la demande ; absent = l'opérateur définit seul.
 * - Capacité non « par défaut » : exige une approbation ET une demande (si un manifeste existe).
 * - Listes : demande ∩ plafond ; demande absente = plafond ; plafond absent = valeur par défaut du catalogue.
 */
export function effectiveGrants(requested: Partial<Record<CapabilityId, GrantConfig>> | undefined, approved: Omit<ApprovedGrants, 'iframe'>): EffectiveGrants {
  const out: EffectiveGrants = {};
  // Garde : un plafond ou une demande qui n'est pas un objet vaut « rien » (jamais d'exception, jamais d'octroi).
  const ceilings: Omit<ApprovedGrants, 'iframe'> = isPlainObject(approved) ? approved : {};
  const wanted = isPlainObject(requested) ? requested : undefined;
  for (const id of CAPABILITY_IDS) {
    const d = CAPABILITIES[id];
    const ceiling = ceilings[id];
    if (ceiling === false) continue;
    const asked = wanted ? wanted[id] : undefined;
    if (!d.defaultGrant) {
      if (ceiling === undefined) continue;
      if (wanted && asked === undefined) continue;
    }
    const ceilingCfg: GrantConfig = isPlainObject(ceiling) ? ceiling : {};
    const askedCfg: GrantConfig = isPlainObject(asked) ? asked : {};
    const cfg: GrantConfig = {};
    for (const [k, v] of Object.entries(ceilingCfg)) if (!(k in d.listKeys)) cfg[k] = v;
    for (const [key, mode] of Object.entries(d.listKeys)) {
      const cl = strings(ceilingCfg[key]) ?? [...(d.listDefaults[key] ?? [])];
      const rq = strings(askedCfg[key]);
      const list = rq ? intersect(rq, cl, mode) : cl;
      cfg[key] = list;
    }
    out[id] = cfg;
  }
  return out;
}

/** Taille maximale de la configuration publique d'une app (octets de JSON). */
export const MAX_CONFIG_BYTES = 8192;

/** Valide la configuration publique (`config`) : objet JSON ≤ 8 Ko, rien de secret. */
export function validateConfig(config: unknown): string[] {
  if (!isPlainObject(config)) return ['config : objet attendu'];
  let size = 0;
  try {
    size = JSON.stringify(config).length;
  } catch {
    size = Infinity;
  }
  return size > MAX_CONFIG_BYTES ? ['config : 8 Ko au maximum'] : [];
}

const EXT_NAME_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** Valide les contributions d'extension d'un manifeste (retourne les erreurs ; vide = valide). */
export function validateExtensionDecls(input: unknown, appUrl?: string): string[] {
  if (!Array.isArray(input)) return ['extensions : tableau attendu'];
  if (input.length > 20) return ['extensions : 20 contributions au maximum'];
  const errors: string[] = [];
  const seen = new Set<string>();
  let origin: string | undefined;
  try {
    origin = appUrl ? new URL(appUrl).origin : undefined;
  } catch {
    /* url invalide : déjà signalée */
  }
  input.forEach((e, i) => {
    const at = `extensions[${i}]`;
    if (!isPlainObject(e)) return void errors.push(`${at} : objet attendu`);
    if (typeof e.name !== 'string' || !EXT_NAME_RE.test(e.name)) errors.push(`${at}.name : minuscules, chiffres et tirets (≤ 64)`);
    else if (seen.has(e.name)) errors.push(`${at}.name : « ${e.name} » en double`);
    else seen.add(e.name);
    if (!isSlotName(e.slot)) errors.push(`${at}.slot : nom de slot attendu (minuscules, chiffres, tirets)`);
    if (e.view !== undefined && !isInternalPath(e.view)) errors.push(`${at}.view : chemin interne de l'app attendu`);
    if (e.order !== undefined && !(typeof e.order === 'number' && Number.isFinite(e.order))) errors.push(`${at}.order : nombre attendu`);
    if (e.height !== undefined && !(typeof e.height === 'number' && e.height >= 0 && e.height <= 5000)) errors.push(`${at}.height : 0 à 5000`);
    if (e.privileges !== undefined && !(Array.isArray(e.privileges) && e.privileges.length <= 10 && e.privileges.every((p) => typeof p === 'string' && p.length > 0 && p.length <= 100))) errors.push(`${at}.privileges : tableau (≤ 10) de textes`);
    if (e.featureFlag !== undefined && !(typeof e.featureFlag === 'string' && e.featureFlag.length > 0 && e.featureFlag.length <= 100)) errors.push(`${at}.featureFlag : texte attendu`);
    if (e.meta !== undefined) {
      if (!isPlainObject(e.meta)) errors.push(`${at}.meta : objet attendu`);
      else {
        let size = 0;
        try {
          size = JSON.stringify(e.meta).length;
        } catch {
          size = Infinity;
        }
        if (size > 4096) errors.push(`${at}.meta : 4 Ko au maximum`);
        const icon = e.meta.iconUrl;
        if (icon !== undefined) {
          let ok = false;
          try {
            const u = new URL(String(icon));
            ok = u.protocol === 'https:' && !!origin && u.origin === origin;
          } catch {
            /* invalide */
          }
          if (!ok) errors.push(`${at}.meta.iconUrl : https et même origine que l'app (pas de pistage par image externe)`);
        }
      }
    }
  });
  return errors;
}

/**
 * Contributions dont le slot est approuvé par l'opérateur (`approved.extensions.contribute`). Les autres sont écartées :
 * l'approbation est le seul moyen d'ajouter un composant à un slot du Core.
 */
export function allowedContributions(decls: readonly EmbedExtensionDecl[] | undefined, approved: Omit<ApprovedGrants, 'iframe'>): EmbedExtensionDecl[] {
  const cfg = isPlainObject(approved) ? approved.extensions : undefined;
  if (!isPlainObject(cfg)) return [];
  const slots = Array.isArray(cfg.contribute) ? (cfg.contribute as string[]) : [];
  return (Array.isArray(decls) ? decls : []).filter((d) => slots.some((s) => slotCovers(s, d.slot)));
}
