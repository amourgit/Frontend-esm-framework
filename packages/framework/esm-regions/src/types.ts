/** @module @category Regions */

// Il n'existe qu'un contenant, la région. Aucun type « racine » : une région a un parent ou n'en a pas.
// Les régions et les éléments sont enregistrés À PLAT ; déplacer = changer `parent` et `order`.

/**
 * Écran défini explicitement : intervalle (`minWidth`…`maxHeight`) ou valeur unique (`width`, `height`), en pixels.
 * `priority` départage deux écrans qui correspondent ; sinon le plus étroit l'emporte.
 */
export interface ScreenRange {
  width?: number;
  height?: number;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  priority?: number;
}
export interface Viewport {
  width: number;
  height: number;
}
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
  /** Toute autre propriété CSS, sans limite (`{ "backdrop-filter": "blur(4px)" }`). */
  css?: Record<string, string>;
}
export interface BehaviorSettings {
  overflow?: 'visible' | 'hidden' | 'auto' | 'scroll';
  sticky?: 'none' | 'top' | 'bottom';
  /** Repli derrière un menu (par écran : surcharger cette valeur). */
  collapse?: boolean;
  /** Les enfants se réordonnent à la souris. */
  sortable?: boolean;
}
export interface VisibilitySettings {
  hidden?: boolean;
  /** Visible dans ces dimensions. */
  dimensions?: string[];
  /** Règle du moteur de matching, évaluée par le port `matches`. */
  rule?: unknown;
  /** N'afficher que si l'app d'origine est active (décidé par l'hôte). */
  requiresActiveApp?: boolean;
}
/** Restrictions d'adoption : des réglages, jamais des règles écrites par le développeur. */
export interface RuleSettings {
  /** Motifs d'identifiants acceptés (`*` final admis). Absent : tout est accepté ; `[]` : rien. */
  accepts?: string[];
  /** Ne quitte pas sa région. */
  keep?: boolean;
  /**
   * Région « en bloc » : tout ce qu'elle contient (à toute profondeur) ne peut pas en sortir. Le contenu se
   * réorganise librement à l'intérieur ; la région elle-même se déplace avec tout son contenu. Chaque région
   * applique SA règle et seulement la sienne : une sous-région peut être un bloc à son tour (poupées russes).
   */
  block?: boolean;
  /**
   * Structure gelée : plus aucun déplacement, création ni retrait à l'intérieur (les réglages de chaque nœud
   * restent modifiables). La région elle-même reste déplaçable, avec tout son contenu.
   */
  lock?: boolean;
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

/** Surcharge propre à un écran : TOUT y est permis, placement compris. */
export type ScreenOverride = Settings & { parent?: string | null; order?: number };

export interface RegionsNode extends Settings {
  parent?: string | null;
  order?: number;
  /** Région retirée par une couche supérieure. */
  deleted?: boolean;
  /** Surcharges par écran : nom défini dans `screens`, ou intervalle direct (`"390"`, `"0-639"`, `"1024-"`). */
  responsive?: Record<string, ScreenOverride>;
}

export interface RegionsDocument {
  screens: Record<string, ScreenRange | null>;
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
  /** Contenu écrit dans le code : ses commandes restent utilisables pendant l'édition. */
  content?: boolean;
}

export interface TreeNode {
  /** Masqué par `visibility.hidden` : reste monté (état, enfants) mais n'est pas affiché. */
  hidden?: boolean;
  kind: NodeKind;
  id: string;
  parent: string | null;
  order: number;
  settings: Settings;
  children: TreeNode[];
}
