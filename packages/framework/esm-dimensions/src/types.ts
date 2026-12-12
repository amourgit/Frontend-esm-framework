/** @module @category Dimensions */
// Modèle de données : voir docs/dimensions/ARCHITECTURE.md.

export type Behavior = 'flat' | 'tree';
export type FieldType = 'string' | 'number' | 'boolean' | 'string[]';
export type FieldValue = string | number | boolean | string[];
export type VersionStatus = 'draft' | 'published' | 'deprecated';
export type TemplateAction = 'read' | 'use' | 'modify' | 'delete' | 'publish';
export type Scope = 'self' | 'subtree';

export interface FieldDefinition {
  type: FieldType;
  default?: FieldValue;
  label?: string;
  description?: string;
  /** Valeurs admises (champs `string` et `string[]`). */
  options?: string[];
}

export interface TemplateSpec {
  behavior: Behavior;
  limits?: { maxDepth?: number; maxChildren?: number };
  /** Toute instance doit être rattachée à une instance du template parent. */
  requireParent?: boolean;
  fields?: Record<string, FieldDefinition>;
  policy?: { allowOverride?: boolean; lockedFields?: string[]; requiredFields?: string[] };
  display?: { selector?: boolean; icon?: string; order?: number };
  extensions?: Record<string, unknown>;
}

export interface TemplateVersion {
  version: string;
  status: VersionStatus;
  spec: TemplateSpec;
}

export interface Template {
  id: string;
  /** Segment d'adresse (ex. `region`) ; à défaut, `id`. */
  slug?: string;
  /** Nom général de l'axe. */
  name: string;
  description?: string;
  category?: string;
  owner?: string;
  /** Template parent (structurel, non versionné). L'ordre et le niveau en sont calculés. */
  parent?: string | null;
  /** Droits par action : privilèges, rôles ou utilisateurs ; interprétés par le port `access`. */
  access?: Partial<Record<TemplateAction, string[]>>;
  versions: TemplateVersion[];
}

export interface Instance {
  id: string;
  templateId: string;
  version: string;
  name: string;
  /** Segment d'adresse, unique dans le template ; à défaut, `id`. */
  slug?: string;
  /** Privilèges exigés pour entrer (et dans toute la descendance) ; vide : ouvert. Le serveur doit les appliquer. */
  access?: string[];
  /** Instance du même template (`tree`) ou du template parent. */
  parentId?: string | null;
  /** Rattachements supplémentaires à d'autres instances du template parent. */
  alsoIn?: string[];
  /** Surcharges des champs de la version. */
  values?: Record<string, FieldValue>;
  order?: number;
  enabled?: boolean;
}

/**
 * Placement d'une app ou d'une contribution, décidé par l'administration (une app ne connaît jamais les identifiants des
 * instances). `contribution` vaut le nom du module (toute l'app) ou `module/nom` (une contribution, prioritaire).
 * Sans placement, l'app est dans la dimension par défaut.
 */
export interface Assignment {
  contribution: string;
  dimensions: string[];
  scope?: Scope;
}

/** Ce qu'une couche de configuration (gabarit, config, administration) apporte. */
export interface DimensionData {
  templates?: Template[];
  instances?: Instance[];
  assignments?: Assignment[];
  /** Instance par défaut de chaque template. */
  defaults?: Record<string, string>;
  /** Réglages du moteur et de son consommateur (voir `DimensionSettings`) ; une couche plus haute remplace clé par clé. */
  settings?: Record<string, unknown>;
  /** Éléments d'une couche inférieure retirés par celle-ci. */
  removed?: { templates?: string[]; instances?: string[]; assignments?: string[] };
}

export interface Issue {
  code: string;
  target: string;
  detail?: string;
}

export interface EffectiveTemplate extends Template {
  slug: string;
  parent: string | null;
  level: number;
}

export interface EffectiveInstance extends Instance {
  slug: string;
  parentId: string | null;
  alsoIn: string[];
  order: number;
  /** Défauts de la version + surcharges. */
  values: Record<string, FieldValue>;
}

export interface Registry {
  /** Triés selon l'ordre calculé par la hiérarchie. */
  templates: EffectiveTemplate[];
  /** Instances utilisables uniquement (activées et cohérentes). */
  instances: EffectiveInstance[];
  assignments: Assignment[];
  defaults: Record<string, string>;
  settings: Record<string, unknown>;
  issues: Issue[];
}
