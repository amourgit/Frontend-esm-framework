/** @module @category Regions */

// Il n'existe qu'un contenant, la région. Aucun type « racine » : une région a un parent ou n'en a pas.
// Les régions et les éléments sont enregistrés À PLAT ; déplacer = changer `parent` et `order`.

export type Device = 'mobile' | 'tablet' | 'desktop';
export type NodeKind = 'region' | 'element';

export interface LayoutSettings {
  /** `free` et `absolute` : les enfants sont placés par leur `position`. */
  mode?: 'flex' | 'grid' | 'absolute' | 'free';
  direction?: 'row' | 'column' | 'row-reverse' | 'column-reverse';
  justify?: 'flex-start' | 'center' | 'flex-end' | 'space-between' | 'space-around' | 'space-evenly';
  align?: 'stretch' | 'flex-start' | 'center' | 'flex-end' | 'baseline';
  wrap?: 'nowrap' | 'wrap' | 'wrap-reverse';
  gap?: string;
  columns?: string;
  rows?: string;
}
export interface SizeSettings {
  width?: string;
  height?: string;
  minWidth?: string;
  minHeight?: string;
  maxWidth?: string;
  maxHeight?: string;
  grow?: number;
  shrink?: number;
  basis?: string;
}
export interface PositionSettings {
  x?: string;
  y?: string;
  /** Superposition. */
  z?: number;
  alignSelf?: 'auto' | 'stretch' | 'flex-start' | 'center' | 'flex-end';
}
export interface AppearanceSettings {
  background?: string;
  color?: string;
  border?: string;
  radius?: string;
  shadow?: string;
  opacity?: number;
  padding?: string;
  margin?: string;
  fontFamily?: string;
  fontSize?: string;
  fontWeight?: string;
  /** Variables de thème locales (`--nom`). */
  vars?: Record<string, string>;
}
export interface BehaviorSettings {
  overflow?: 'visible' | 'hidden' | 'auto' | 'scroll';
  sticky?: 'none' | 'top' | 'bottom';
  /** Repli derrière un menu. */
  collapse?: 'never' | 'mobile' | 'always';
  /** Les enfants se réordonnent à la souris. */
  sortable?: boolean;
}
export interface VisibilitySettings {
  hidden?: boolean;
  hideOn?: Device[];
  /** Visible si l'utilisateur a l'un de ces rôles. */
  roles?: string[];
  /** Visible dans ces dimensions. */
  dimensions?: string[];
  /** Règle du moteur de matching, évaluée par le port `matches`. */
  rule?: unknown;
}
/** Restrictions d'adoption : des réglages, jamais des règles écrites par le développeur. */
export interface RuleSettings {
  /** Motifs d'identifiants acceptés (`*` final admis). Absent : tout est accepté ; `[]` : rien. */
  accepts?: string[];
  /** Ne quitte pas sa région. */
  keep?: boolean;
}
/** Région éphémère (annonce, bannière). */
export interface LifetimeSettings {
  /** Date ISO d'expiration. */
  expiresAt?: string;
}

export interface Settings {
  name?: string;
  layout?: LayoutSettings;
  size?: SizeSettings;
  position?: PositionSettings;
  appearance?: AppearanceSettings;
  behavior?: BehaviorSettings;
  visibility?: VisibilitySettings;
  rules?: RuleSettings;
  lifetime?: LifetimeSettings;
  /** Propriétés d'un élément, selon son schéma de configuration. */
  props?: Record<string, unknown>;
}

export type ResponsiveSettings = Partial<Record<Exclude<Device, 'desktop'>, Settings>>;

export interface RegionsNode extends Settings {
  parent?: string | null;
  order?: number;
  /** Surcharges par taille d'écran. */
  responsive?: ResponsiveSettings;
}

export interface RegionsDocument {
  regions: Record<string, RegionsNode>;
  elements: Record<string, RegionsNode>;
}

/** Élément réellement présent (extension déclarée par une app). */
export interface PresentElement {
  id: string;
  /** Région PROPOSÉE par l'app. */
  region?: string;
  order?: number;
  /** Nom lisible et app d'origine, pour le registre. */
  label?: string;
  app?: string;
}

export interface TreeNode {
  kind: NodeKind;
  id: string;
  parent: string | null;
  order: number;
  settings: Settings;
  children: TreeNode[];
}
