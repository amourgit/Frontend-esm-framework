/** @module @category Extension */

/**
 * Fenêtres d'outils du shell (façon IntelliJ).
 *
 * Le shell porte deux rails fixes (gauche et droite) et trois zones redimensionnables
 * (gauche, droite, bas). Chaque entrée d'un rail est une **extension** : sa `meta`
 * (`ToolWindowMeta`) décrit le bouton du rail, son composant est le contenu de la zone
 * associée, affiché quand le bouton est actif.
 *
 *   rail gauche, groupe haut  → slot `shell-rail-left-slot`   → zone gauche (sidebar de l'app)
 *   rail gauche, groupe bas   → slot `shell-rail-bottom-slot` → zone basse (ex. terminal)
 *   rail droit, groupe haut   → slot `shell-rail-right-slot`  → zone droite (options globales)
 *   rail droit, groupe bas    → slot `shell-rail-bottom-slot` + `meta.rail: 'right'` → zone basse
 *
 * Déclaration dans le `routes.json` d'une app :
 * `{ "slot": "shell-rail-left-slot", "component": "projectPanel", "meta": ToolWindowMeta }`.
 *
 * Les rails gauche et bas n'affichent que les extensions de l'app active, sauf celles qui
 * déclarent `meta.global: true` (toujours visibles, quelle que soit l'app active, comme le rail
 * droit). Le rail droit est entièrement global (toutes les apps, y compris celles qui ne sont
 * pas montées).
 */
export const SHELL_RAIL_LEFT_SLOT = 'shell-rail-left-slot';
export const SHELL_RAIL_BOTTOM_SLOT = 'shell-rail-bottom-slot';
export const SHELL_RAIL_RIGHT_SLOT = 'shell-rail-right-slot';

/** Zone du shell dans laquelle une fenêtre d'outils affiche son contenu. */
export type ToolWindowAnchor = 'left' | 'bottom' | 'right';

/** Slot de rail associé à chaque zone. */
export const TOOL_WINDOW_SLOTS: Readonly<Record<ToolWindowAnchor, string>> = {
  left: SHELL_RAIL_LEFT_SLOT,
  bottom: SHELL_RAIL_BOTTOM_SLOT,
  right: SHELL_RAIL_RIGHT_SLOT,
};

/**
 * Compartiment propre : bloc vertical redimensionnable d'une zone latérale (gauche ou droite).
 *
 * Une zone latérale est une pile verticale de compartiments dont les hauteurs, exprimées en
 * **pourcentage de la hauteur de la zone**, totalisent toujours 100 : jamais de débordement. Chaque
 * compartiment défile en interne quand son contenu est trop haut, et peut être redimensionné librement
 * (dans ses bornes) face à ses voisins.
 *
 * Toutes les valeurs sont optionnelles : celles qui manquent prennent `DEFAULT_COMPARTMENT_HEIGHTS`.
 */
export interface ToolWindowCompartment {
  /** Hauteur de base à l'ouverture, en % de la zone (défaut 40). */
  height?: number;
  /** Hauteur minimale, en % de la zone (défaut 15). */
  minHeight?: number;
  /** Hauteur maximale, en % de la zone (défaut 100). */
  maxHeight?: number;
}

/** Hauteurs (en % de la zone) d'un compartiment propre dont l'app n'a pas précisé les valeurs. */
export const DEFAULT_COMPARTMENT_HEIGHTS: Readonly<Required<ToolWindowCompartment>> = {
  height: 40,
  minHeight: 15,
  maxHeight: 100,
};

/** Hauteurs résolues d'un compartiment propre : `minHeight <= height <= maxHeight`, tout dans ]0, 100]. */
export type ResolvedToolWindowCompartment = Required<ToolWindowCompartment>;

/** Métadonnées d'une fenêtre d'outils (bouton de rail + titre de zone). */
export interface ToolWindowMeta {
  /** Titre par défaut : info-bulle du bouton et en-tête de la zone. */
  title: string;
  /** Clé de traduction du titre (optionnelle). */
  titleKey?: string;
  /** Nom d'icône lucide (ex. `Users`), résolu par le shell dans une liste blanche. */
  icon?: string;
  /**
   * Icône personnalisée (apps distantes/fédérées qui ne trouvent pas leur bonheur dans la liste
   * blanche) : URL `https://…`, chemin absolu `/…` ou `data:image/svg+xml|png|webp…`. Affichée comme un
   * masque monochrome (elle prend la couleur du rail) : fournir une icône d'une seule teinte. Prioritaire
   * sur `icon`. Jamais injectée comme HTML : aucun script ne peut s'exécuter.
   */
  iconUrl?: string;
  /** Ordre d'affichage dans le rail (croissant) ; défaut : ordre du slot. */
  order?: number;
  /**
   * Rails gauche et bas : l'entrée reste affichée quelle que soit l'app active (option globale,
   * ex. Annuaire, News), au lieu de n'apparaître que quand son app est montée. Sans effet sur
   * le rail droit, déjà global.
   */
  global?: boolean;
  /**
   * Zone basse uniquement : rail qui porte le bouton. `left` (défaut) : groupe bas du rail gauche ;
   * `right` : groupe bas du rail droit. Dans les deux cas le contenu s'ouvre dans la zone basse,
   * qui occupe toute la largeur entre les rails.
   */
  rail?: 'left' | 'right';
  /**
   * Zones gauche et droite uniquement : où s'affiche le contenu.
   *
   * - `'default'` (ou absent) : dans le **compartiment par défaut** de la zone, partagé avec les autres
   *   fenêtres d'outils du rail (une seule y est affichée à la fois). Ses dimensions sont fixées par le
   *   shell et ne sont pas modifiables par les apps.
   * - un objet `ToolWindowCompartment` : dans un **compartiment propre**, empilé verticalement sous/sur les
   *   autres, ouvert indépendamment du compartiment par défaut. L'app y définit la hauteur de base, le
   *   minimum et le maximum (en % de la zone) ; les valeurs omises prennent `DEFAULT_COMPARTMENT_HEIGHTS`.
   *
   * Sans effet sur la zone basse.
   */
  compartment?: 'default' | ToolWindowCompartment;
  /**
   * Zone ouverte par le clic sur l'option, **indépendante du rail qui la porte** : une option du rail gauche peut
   * ouvrir la zone droite ou la zone basse. Absente : la zone qui correspond à la position dans le rail.
   *
   * C'est une proposition : l'utilisateur la remplace par un clic droit sur l'option, ou sur son groupe. Une option
   * qui ne fait que naviguer vers une page n'a pas de zone à ouvrir et n'en déclare pas.
   */
  opening?: ToolWindowOpening;
  /**
   * Groupe du rail où se range l'option : un nom libre (lettres, chiffres, tirets), par exemple `outils` ou `ia`. Absent :
   * `top` (ou `bottom` pour un slot de zone basse). Le groupe est une région `groupe.<nom>` du rail (`page.rail-gauche.groupe.outils`) : il est créé
   * dès qu'une option s'y range, ou déclaré par une app dans ses `regions`. Son placement est celui du moteur de régions.
   */
  group?: string;
  /**
   * Quand l'option est visible, avec la même syntaxe que les régions (`visibility` d'un `routes.json`) : une règle
   * (`rule`, évaluée par le moteur de régions : route, rôle…), des dimensions, un masquage explicite, ou l'exigence
   * que l'app d'origine soit active. Une proposition : l'utilisateur et les couches de configuration la remplacent.
   * Absente : l'option reste visible tant que son app est active (ou `global`).
   */
  visibility?: ToolWindowVisibility;
}

/** Visibilité d'une option de rail (`ToolWindowMeta.visibility`), identique à celle des régions. */
export interface ToolWindowVisibility {
  /** Règle du moteur de régions, par exemple `{ "route": ["/rh/*"] }` ou `{ "notRoute": ["/login*"] }`. */
  rule?: unknown;
  /** Visible seulement dans ces dimensions. */
  dimensions?: string[];
  /** Masquée d'office (visible en mode édition pour pouvoir la réafficher). */
  hidden?: boolean;
  /** N'afficher que si l'app d'origine est active. Défaut : vrai, sauf `meta.global`. */
  requiresActiveApp?: boolean;
}

/** Configuration d'ouverture d'une option (`ToolWindowMeta.opening`). */
export interface ToolWindowOpening {
  /** Zone à ouvrir. */
  zone: ToolWindowAnchor;
  /** Zones latérales : compartiment `default` de la zone ou compartiment `separate` (empilé). */
  mode?: 'default' | 'separate';
}

const COMPARTMENT_KEYS = ['height', 'minHeight', 'maxHeight'] as const;

/**
 * Résout `meta.compartment` : `null` pour le compartiment par défaut, sinon les hauteurs d'un compartiment
 * propre, complétées par `DEFAULT_COMPARTMENT_HEIGHTS` puis rendues cohérentes (`min <= base <= max`).
 */
export function getToolWindowCompartment(meta: { compartment?: unknown }): ResolvedToolWindowCompartment | null {
  const raw = meta.compartment;
  if (!raw || raw === 'default' || typeof raw !== 'object') return null;
  const value = (key: (typeof COMPARTMENT_KEYS)[number]) => {
    const n = (raw as Record<string, unknown>)[key];
    return typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 100 ? n : DEFAULT_COMPARTMENT_HEIGHTS[key];
  };
  const minHeight = value('minHeight');
  const maxHeight = Math.max(minHeight, value('maxHeight'));
  const height = Math.min(maxHeight, Math.max(minHeight, value('height')));
  return { height, minHeight, maxHeight };
}

/** Vrai si `url` est une URL d'icône autorisée (`ToolWindowMeta.iconUrl`). */
export function isSafeToolWindowIconUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length === 0) return false;
  return /^(https:\/\/|\/(?!\/)|data:image\/(svg\+xml|png|webp|gif|jpeg)[;,])/i.test(url);
}

/**
 * Liste précise des problèmes d'une `meta` de fenêtre d'outils (vide = valide). Sert aux messages
 * d'avertissement à l'enregistrement : une entrée invalide n'apparaît pas dans les rails, et le dire
 * clairement évite de chercher pourquoi à l'intégration d'une app distante.
 */
export function getToolWindowMetaProblems(meta: unknown): string[] {
  if (!meta || typeof meta !== 'object') return ['`meta` est absente : ajouter au moins { "title": "…" }'];
  const m = meta as Record<string, unknown>;
  const problems: string[] = [];
  if (typeof m.title !== 'string' || m.title.length === 0) problems.push('`title` doit être une chaîne non vide');
  if (m.titleKey !== undefined && typeof m.titleKey !== 'string') problems.push('`titleKey` doit être une chaîne');
  if (m.icon !== undefined && typeof m.icon !== 'string') problems.push('`icon` doit être une chaîne');
  if (m.iconUrl !== undefined && !isSafeToolWindowIconUrl(m.iconUrl))
    problems.push('`iconUrl` doit commencer par https://, / ou data:image/(svg+xml|png|webp|gif|jpeg)');
  if (m.order !== undefined && (typeof m.order !== 'number' || !Number.isFinite(m.order)))
    problems.push('`order` doit être un nombre fini');
  if (m.global !== undefined && typeof m.global !== 'boolean') problems.push('`global` doit être un booléen');
  if (m.rail !== undefined && m.rail !== 'left' && m.rail !== 'right') problems.push('`rail` vaut "left" ou "right"');
  if (m.group !== undefined && (typeof m.group !== 'string' || !/^[a-z0-9][a-z0-9-]{0,39}$/i.test(m.group)))
    problems.push('`group` est un nom de lettres, chiffres et tirets (40 caractères au plus)');
  if (m.visibility !== undefined) {
    const v = m.visibility as Record<string, unknown> | null;
    if (!v || typeof v !== 'object' || Array.isArray(v)) {
      problems.push('`visibility` doit être un objet { rule?, dimensions?, hidden?, requiresActiveApp? }');
    } else {
      if (v.rule !== undefined && (v.rule === null || typeof v.rule !== 'object'))
        problems.push('`visibility.rule` est une règle du moteur de régions (objet ou liste)');
      if (
        v.dimensions !== undefined &&
        (!Array.isArray(v.dimensions) || v.dimensions.some((d) => typeof d !== 'string'))
      )
        problems.push('`visibility.dimensions` est une liste de noms de dimensions');
      for (const key of ['hidden', 'requiresActiveApp'] as const) {
        if (v[key] !== undefined && typeof v[key] !== 'boolean') problems.push(`\`visibility.${key}\` est un booléen`);
      }
    }
  }
  if (m.opening !== undefined) {
    const o = m.opening as Record<string, unknown> | null;
    if (!o || typeof o !== 'object' || Array.isArray(o)) {
      problems.push('`opening` doit être un objet { zone, mode? }');
    } else {
      if (o.zone !== 'left' && o.zone !== 'right' && o.zone !== 'bottom')
        problems.push('`opening.zone` vaut \"left\", \"right\" ou \"bottom\"');
      if (o.mode !== undefined && o.mode !== 'default' && o.mode !== 'separate')
        problems.push('`opening.mode` vaut \"default\" ou \"separate\"');
    }
  }
  if (m.compartment !== undefined && m.compartment !== 'default') {
    const c = m.compartment as Record<string, unknown> | null;
    if (!c || typeof c !== 'object' || Array.isArray(c)) {
      problems.push('`compartment` vaut \"default\" ou un objet { height, minHeight, maxHeight }');
    } else {
      for (const key of COMPARTMENT_KEYS) {
        const n = c[key];
        if (n !== undefined && (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || n > 100))
          problems.push(`\`compartment.${key}\` doit être un nombre dans ]0, 100] (pourcentage de la zone)`);
      }
      const resolved = getToolWindowCompartment({ compartment: c });
      if (resolved && problems.length === 0) {
        const { minHeight, maxHeight } = {
          minHeight: (c.minHeight as number | undefined) ?? DEFAULT_COMPARTMENT_HEIGHTS.minHeight,
          maxHeight: (c.maxHeight as number | undefined) ?? DEFAULT_COMPARTMENT_HEIGHTS.maxHeight,
        };
        if (minHeight > maxHeight)
          problems.push('`compartment.minHeight` ne peut pas dépasser `compartment.maxHeight`');
      }
    }
  }
  return problems;
}

/** Valide une `meta` d'extension : vrai si c'est une `ToolWindowMeta` exploitable. */
export function isToolWindowMeta(meta: unknown): meta is ToolWindowMeta {
  return getToolWindowMetaProblems(meta).length === 0;
}

/** Vrai si `slot` est l'un des slots de rail du shell. */
export function isToolWindowSlot(slot: string): boolean {
  return (Object.values(TOOL_WINDOW_SLOTS) as string[]).includes(slot);
}
