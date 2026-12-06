/**
 * Runtime navigateur du contrat de thème EGEN (format Tweakcn).
 *
 * - couche de base : un bloc <style> `:root { … } .dark { … }` ;
 * - mode clair/sombre : classe `dark` sur l'élément racine (convention shadcn / Tailwind v4, comme Tweakcn) ;
 * - surcharges : blocs <style> superposés après la base, globaux ou limités à une zone (`scope`) ;
 * - sans DOM (rendu serveur, tests Node), l'état est tenu à jour et rien n'est écrit.
 */
import {
  assertSafeThemeProps,
  assertSafeThemeStyles,
  extensionsOf,
  formatColor,
  themeStylesToCss,
  THEME_COLOR_KEYS,
  type ThemeColorFormat,
  type ThemeCssScope,
  type ThemeMode,
  type ThemeStyleProps,
  type PartialThemeStyles,
  type ThemeStyles,
} from './theme-styles.js';
import { tokenOverrideVars } from './skeleton/css-vars.js';
import { DERIVED_COLOR_KEYS } from './skeleton/derive.js';
import { resolveTheme, type ResolvedTheme } from './skeleton/resolve.js';
import { assertSafeTokens } from './skeleton/safety.js';
import { loadThemeFonts, type ThemeFontOptions } from './fonts.js';

export interface ThemeStylesRuntimeOptions {
  /** Élément portant la classe de mode. Défaut : document.documentElement. */
  root?: HTMLElement;
  /** Identifiant du <style> de base. Défaut : "egen-theme". */
  styleId?: string;
  /** Reformatage des couleurs. Défaut : "raw" (valeurs telles qu'enregistrées). */
  colorFormat?: ThemeColorFormat;
  /** Classe du mode sombre. Défaut : "dark". */
  darkClass?: string;
  /**
   * "complete" (défaut) : variables historiques + couleurs étendues + tokens du squelette (valeurs résolues).
   * "standard" : les seules 44 variables historiques.
   */
  scope?: ThemeCssScope;
  /**
   * Polices du thème : chargées automatiquement à chaque `apply()` (Google Fonts par défaut). `false` : aucune.
   * Voir `ThemeFontOptions` pour héberger les polices soi-même.
   */
  fonts?: false | ThemeFontOptions;
}

export type { PartialThemeStyles };

export type ThemeRuntimeEvent =
  | { type: 'apply'; styles: ThemeStyles }
  | { type: 'mode'; mode: ThemeMode }
  | { type: 'override'; id: string; removed: boolean };

/** Nom de la variable CSS d'une clé du contrat (quelques clés brutes ont un nom de variable différent). */
export function themeKeyToVariable(key: string): string {
  switch (key) {
    case 'shadow-offset-x':
      return 'shadow-x';
    case 'shadow-offset-y':
      return 'shadow-y';
    case 'letter-spacing':
      return 'tracking-normal';
    default:
      return key;
  }
}

const COLOR_KEYS = new Set<string>([...THEME_COLOR_KEYS, 'shadow-color', ...DERIVED_COLOR_KEYS]);
/** Sélecteur de zone : classes, id, attributs simples, combinateurs — sans accolades ni point-virgule. */
const SAFE_SCOPE_RE = /^[A-Za-z0-9\s.#\[\]="'_*>+~:,-]{1,200}$/;

export class ThemeStylesRuntime {
  private readonly rootOption?: HTMLElement;
  private readonly styleId: string;
  private readonly colorFormat: ThemeColorFormat;
  private readonly darkClass: string;
  private readonly scope: ThemeCssScope;
  private readonly fonts: false | ThemeFontOptions;
  private fontHrefs: string[] = [];
  private baseCss: string | null = null;
  private styles: ThemeStyles | null = null;
  private mode: ThemeMode = 'light';
  private readonly overrides = new Map<string, { css: string }>();
  private readonly listeners = new Set<(e: ThemeRuntimeEvent) => void>();

  constructor(options: ThemeStylesRuntimeOptions = {}) {
    this.rootOption = options.root;
    this.styleId = options.styleId ?? 'egen-theme';
    this.colorFormat = options.colorFormat ?? 'raw';
    this.darkClass = options.darkClass ?? 'dark';
    this.scope = options.scope ?? 'complete';
    this.fonts = options.fonts ?? {};
  }

  /** Applique (ou remplace) le thème de base, puis le mode si fourni. */
  apply(styles: ThemeStyles, mode?: ThemeMode): void {
    assertSafeThemeStyles(styles); // les données viennent du réseau : refusées avant toute écriture
    this.styles = styles;
    this.writeBase();
    if (mode) this.setMode(mode, false);
    this.emit({ type: 'apply', styles });
  }

  getStyles(): ThemeStyles | null {
    return this.styles;
  }

  /** CSS de base généré pour le thème appliqué (ce qui est écrit dans `<style id="egen-theme">`). */
  getBaseCss(): string | null {
    return this.baseCss;
  }

  /** URL des feuilles de polices demandées pour le thème appliqué. */
  getFontHrefs(): readonly string[] {
    return this.fontHrefs;
  }

  /**
   * Clés d'extension du thème (tout ce qui n'est ni `light`, `dark` ni `tokens`) : données propres au déploiement,
   * conservées telles quelles et jamais écrites en CSS. À lire ici plutôt que de les redemander au backend.
   */
  getExtensions(): Record<string, unknown> {
    return this.styles ? extensionsOf(this.styles) : {};
  }

  /**
   * Thème RÉSOLU (couleurs étendues et tokens compris) : de quoi lire une valeur en JavaScript
   * (`getResolved()?.tokens.layout.sidebar.width`) sans relire le CSS.
   */
  getResolved(): ResolvedTheme | null {
    return this.styles ? resolveTheme(this.styles) : null;
  }

  getMode(): ThemeMode {
    return this.mode;
  }

  setMode(mode: ThemeMode, notify = true): void {
    this.mode = mode;
    const root = this.root();
    if (root) root.classList.toggle(this.darkClass, mode === 'dark');
    if (notify) this.emit({ type: 'mode', mode });
  }

  toggleMode(): ThemeMode {
    const next: ThemeMode = this.mode === 'dark' ? 'light' : 'dark';
    this.setMode(next);
    return next;
  }

  /**
   * Superpose des valeurs partielles au thème de base. `scope` (sélecteur CSS) limite l'effet à une zone ;
   * sans `scope`, la surcharge est globale. Réutiliser le même `id` remplace la surcharge précédente.
   */
  setOverride(id: string, partial: PartialThemeStyles, options: { scope?: string } = {}): void {
    assertSafeThemeProps(partial.light as Record<string, unknown> | undefined, 'light');
    assertSafeThemeProps(partial.dark as Record<string, unknown> | undefined, 'dark');
    if (partial.tokens !== undefined) assertSafeTokens(partial.tokens);
    if (options.scope !== undefined && !SAFE_SCOPE_RE.test(options.scope)) throw new Error('scope invalide');
    const css = this.buildOverrideCss(partial, options.scope);
    this.overrides.set(id, { css });
    this.writeOverride(id, css);
    this.emit({ type: 'override', id, removed: false });
  }

  removeOverride(id: string): void {
    if (!this.overrides.delete(id)) return;
    this.doc()
      ?.querySelector(`style[data-egen-override="${cssEscape(id)}"]`)
      ?.remove();
    this.emit({ type: 'override', id, removed: true });
  }

  clearOverrides(): void {
    for (const id of [...this.overrides.keys()]) this.removeOverride(id);
  }

  listOverrides(): string[] {
    return [...this.overrides.keys()];
  }

  subscribe(listener: (e: ThemeRuntimeEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Retire les blocs <style> et la classe de mode. */
  destroy(): void {
    const doc = this.doc();
    doc?.getElementById(this.styleId)?.remove();
    this.overrides.clear();
    doc?.querySelectorAll('style[data-egen-override]').forEach((n) => n.remove());
    doc?.querySelectorAll('link[data-egen-theme-font]').forEach((n) => n.remove());
    this.root()?.classList.remove(this.darkClass);
    this.listeners.clear();
    this.styles = null;
    this.baseCss = null;
    this.fontHrefs = [];
  }

  // -------------------------------------------------------------------------------------------------------------------

  private doc(): Document | null {
    return typeof document === 'undefined' ? null : document;
  }

  private root(): HTMLElement | null {
    return this.rootOption ?? this.doc()?.documentElement ?? null;
  }

  private emit(e: ThemeRuntimeEvent): void {
    this.listeners.forEach((l) => l(e));
  }

  private writeBase(): void {
    const doc = this.doc();
    if (!this.styles) return;
    if (!doc) {
      this.baseCss = themeStylesToCss(this.styles, { colorFormat: this.colorFormat, scope: this.scope });
      return;
    }
    let el = doc.getElementById(this.styleId) as HTMLStyleElement | null;
    if (!el) {
      el = doc.createElement('style');
      el.id = this.styleId;
      // La base passe toujours avant les surcharges.
      const firstOverride = doc.head.querySelector('style[data-egen-override]');
      doc.head.insertBefore(el, firstOverride);
    }
    this.baseCss = themeStylesToCss(this.styles, { colorFormat: this.colorFormat, scope: this.scope });
    el.textContent = this.baseCss;
    this.fontHrefs = this.fonts === false ? [] : loadThemeFonts(this.styles, this.fonts, doc);
  }

  private writeOverride(id: string, css: string): void {
    const doc = this.doc();
    if (!doc) return;
    const selector = `style[data-egen-override="${cssEscape(id)}"]`;
    let el = doc.head.querySelector(selector) as HTMLStyleElement | null;
    if (!el) {
      el = doc.createElement('style');
      el.setAttribute('data-egen-override', id);
      doc.head.appendChild(el);
    }
    el.textContent = css;
  }

  private buildOverrideCss(partial: PartialThemeStyles, scope?: string): string {
    const rule = (selector: string, props?: Partial<ThemeStyleProps>) => {
      const decls = Object.entries(props ?? {})
        .filter((e): e is [string, string] => typeof e[1] === 'string')
        .map(([k, v]) => `\n  --${themeKeyToVariable(k)}: ${COLOR_KEYS.has(k) ? formatColor(v, this.colorFormat) : v};`)
        .join('');
      return decls ? `${selector} {${decls}\n}` : '';
    };
    const light = scope ?? ':root';
    const dark = scope ? `.${this.darkClass} ${scope}` : `.${this.darkClass}`;
    // Les tokens ne dépendent pas du mode : ils s'écrivent une fois, avec le bloc clair.
    const tokenDecls = tokenOverrideVars(partial.tokens, (v) => formatColor(v, this.colorFormat))
      .map(([name, value]) => `\n  ${name}: ${value};`)
      .join('');
    const lightRule = rule(light, partial.light);
    const lightWithTokens = tokenDecls
      ? lightRule
        ? lightRule.replace(/\n\}$/, `${tokenDecls}\n}`)
        : `${light} {${tokenDecls}\n}`
      : lightRule;
    return [lightWithTokens, rule(dark, partial.dark)].filter(Boolean).join('\n\n');
  }
}

function cssEscape(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}
