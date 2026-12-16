/** @module @category Regions */
import type { RegionsDocument, RegionsNode, ScreenOverride, ScreenRange } from './types.js';

// Tout document venu de l'extérieur (app, stockage, serveur) passe ici : l'invalide est ignoré, jamais fatal.
// La table `FIELDS` décrit chaque réglage : le panneau d'édition peut se générer à partir d'elle.

export type FieldSpec =
  | { type: 'enum'; values: readonly string[] }
  | { type: 'css' }
  | { type: 'text' }
  | { type: 'number'; min: number; max: number }
  | { type: 'boolean' }
  | { type: 'list'; values?: readonly string[] }
  | { type: 'vars' }
  | { type: 'css-map' }
  | { type: 'date' }
  | { type: 'json' };

const choice = (...values: string[]): FieldSpec => ({ type: 'enum', values });
const css: FieldSpec = { type: 'css' };
const number = (min: number, max: number): FieldSpec => ({ type: 'number', min, max });
const ALIGN = ['stretch', 'flex-start', 'center', 'flex-end'];

export const FIELDS: Readonly<Record<string, Readonly<Record<string, FieldSpec>>>> = {
  layout: {
    mode: choice('flex', 'grid', 'absolute', 'free'),
    direction: choice('row', 'column', 'row-reverse', 'column-reverse'),
    justify: choice('flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly'),
    align: choice(...ALIGN, 'baseline'),
    wrap: choice('nowrap', 'wrap', 'wrap-reverse'),
    gap: css,
    columns: css,
    rows: css,
  },
  size: {
    width: css,
    height: css,
    minWidth: css,
    minHeight: css,
    maxWidth: css,
    maxHeight: css,
    grow: number(0, 1000),
    shrink: number(0, 1000),
    basis: css,
  },
  position: { x: css, y: css, z: number(-1000, 1000), alignSelf: choice('auto', ...ALIGN) },
  appearance: {
    background: css,
    color: css,
    border: css,
    radius: css,
    shadow: css,
    opacity: number(0, 1),
    padding: css,
    margin: css,
    fontFamily: css,
    fontSize: css,
    fontWeight: css,
    vars: { type: 'vars' },
    css: { type: 'css-map' },
  },
  behavior: {
    overflow: choice('visible', 'hidden', 'auto', 'scroll'),
    sticky: choice('none', 'top', 'bottom'),
    collapse: { type: 'boolean' },
    sortable: { type: 'boolean' },
  },
  visibility: {
    hidden: { type: 'boolean' },
    dimensions: { type: 'list' },
    rule: { type: 'json' },
    requiresActiveApp: { type: 'boolean' },
  },
  rules: { accepts: { type: 'list' }, keep: { type: 'boolean' }, block: { type: 'boolean' }, lock: { type: 'boolean' } },
  lifetime: { expiresAt: { type: 'date' } },
};

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);
export const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
export const isSafeId = (id: unknown): id is string =>
  typeof id === 'string' && /^[^\s"'<>\\]{1,160}$/.test(id) && !FORBIDDEN.has(id);

/** Valeur CSS : toutes unités et fonctions, sans pouvoir sortir de la déclaration ni charger un script. */
export const isSafeCss = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= 500 &&
  !/[;{}<>\\]|expression\s*\(|javascript:/i.test(value) &&
  [...value.matchAll(/url\(\s*['"]?([^'")]*)/gi)].every((m) => /^(https:\/\/|\/(?!\/)|data:image\/)/i.test(m[1]));

export function isValidValue(spec: FieldSpec, value: unknown): boolean {
  switch (spec.type) {
    case 'enum':
      return spec.values.includes(value as string);
    case 'css':
      return isSafeCss(value);
    case 'text':
      return typeof value === 'string' && value.length <= 120;
    case 'number':
      return typeof value === 'number' && value >= spec.min && value <= spec.max;
    case 'boolean':
      return typeof value === 'boolean';
    case 'list':
      return (
        Array.isArray(value) &&
        value.every((item) => typeof item === 'string' && (!spec.values || spec.values.includes(item)))
      );
    case 'vars':
      return isObject(value) && Object.entries(value).every(([k, v]) => /^--[\w-]+$/.test(k) && isSafeCss(v));
    case 'css-map':
      return isObject(value) && Object.entries(value).every(([k, v]) => /^-?[a-zA-Z][\w-]*$/.test(k) && isSafeCss(v));
    case 'date':
      return typeof value === 'string' && !Number.isNaN(Date.parse(value));
    case 'json':
      return value !== undefined;
  }
}

/**
 * Nettoie un nœud. `null` est conservé : dans une couche, il signifie « revenir au défaut ».
 */
function sanitizeSettings(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'name' && (value === null || isValidValue({ type: 'text' }, value))) out.name = value;
    else if (key === 'props' && isObject(value)) out.props = JSON.parse(JSON.stringify(value));
    else if (Object.prototype.hasOwnProperty.call(FIELDS, key) && isObject(value)) {
      const family: Record<string, unknown> = {};
      for (const [field, v] of Object.entries(value)) {
        const spec = Object.prototype.hasOwnProperty.call(FIELDS[key], field) ? FIELDS[key][field] : null;
        if (spec && (v === null || isValidValue(spec, v))) family[field] = v;
      }
      out[key] = family;
    }
  }
  return out;
}

const PIXELS = ['width', 'height', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight'] as const;

export function sanitizeScreen(raw: unknown): ScreenRange | null {
  if (!isObject(raw)) return null;
  const out: ScreenRange = {};
  for (const key of PIXELS) {
    const value = raw[key];
    if (typeof value === 'number' && value >= 0 && Number.isFinite(value)) out[key] = value;
  }
  if (!Object.keys(out).length) return null;
  if (Number.isFinite(raw.priority)) out.priority = raw.priority as number;
  return out;
}

function sanitizePlacement(raw: Record<string, unknown>) {
  const out = sanitizeSettings(raw) as ScreenOverride;
  if (raw.parent === null || isSafeId(raw.parent)) out.parent = raw.parent;
  if (Number.isFinite(raw.order)) out.order = raw.order as number;
  return out;
}

export function sanitizeNode(raw: unknown): RegionsNode | null {
  if (!isObject(raw)) return null;
  const out = sanitizePlacement(raw) as RegionsNode;
  if (typeof raw.deleted === 'boolean') out.deleted = raw.deleted;
  if (isObject(raw.responsive)) {
    out.responsive = {};
    for (const [screen, value] of Object.entries(raw.responsive)) {
      if (isSafeId(screen) && isObject(value)) out.responsive[screen] = sanitizePlacement(value);
    }
  }
  return out;
}

export const emptyDocument = (): RegionsDocument => ({ screens: {}, regions: {}, elements: {} });

export function sanitizeDocument(raw: unknown): RegionsDocument {
  const document = emptyDocument();
  if (!isObject(raw)) return document;
  if (isObject(raw.screens)) {
    for (const [name, value] of Object.entries(raw.screens)) {
      // `null` retire l'écran défini par une couche inférieure.
      const screen = value === null ? null : sanitizeScreen(value);
      if (isSafeId(name) && (value === null || screen)) document.screens[name] = screen;
    }
  }
  for (const bucket of ['regions', 'elements'] as const) {
    const entries = raw[bucket];
    if (!isObject(entries)) continue;
    for (const [id, value] of Object.entries(entries)) {
      const node = isSafeId(id) ? sanitizeNode(value) : null;
      if (node) document[bucket][id] = node;
    }
  }
  return document;
}
