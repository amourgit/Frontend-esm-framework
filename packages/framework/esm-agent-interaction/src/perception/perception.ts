/**
 * Perception : `ui.describe` (étape F3.1, architecture §13.3). Lit la page et en renvoie un
 * instantané des éléments **interactifs** et des **repères** visibles, avec le nom accessible
 * calculé selon les règles ARIA.
 *
 * Protections, appliquées ici et non confiées à l'appelant :
 *  - la valeur d'un champ mot de passe ou marqué `data-agent-sensitive` n'est jamais lue ;
 *  - le contenu d'une zone `data-agent-forbidden` n'est pas décrit (l'agent n'y agit pas) ;
 *  - la taille est plafonnée (nombre d'éléments, nombre de nœuds parcourus).
 * Le texte lu est une donnée, jamais un ordre.
 */
import { computeAccessibleName } from 'dom-accessibility-api';
import type { UiElement, UiElementState, UiRiskHint, UiSnapshot } from '@egen-civitas/esm-agent-protocol';
import { OVERLAY_SELECTOR, SKIPPED_TAGS, childrenOf, clean, hidesBranch, isDisabled, isRenderedStyle } from './dom.js';
import { GENERIC_ROLE, TEXT_AS_NAME_ROLES, isField, isInteractiveRole, roleOf } from './roles.js';
import { SnapshotStore } from './snapshot-store.js';
import type { RefResolution, SnapshotEntry } from './snapshot-store.js';

export interface PerceptionOptions {
  /** Document à lire. Par défaut le document global. */
  document?: Document;
  /** Identifiant du cadre où tourne ce moteur. Par défaut `main`. */
  frameId?: string;
  /** Éléments renvoyés par défaut. 300. */
  defaultMaxElements?: number;
  /** Plafond absolu d'éléments, quoi que demande l'appelant. 1 000. */
  hardMaxElements?: number;
  /** Nœuds parcourus au plus (borne le temps passé sur la page). 20 000. */
  maxNodes?: number;
  /** Instantanés dont les références restent valables. 5. */
  keepSnapshots?: number;
  /**
   * Exiger une boîte à l'écran pour tenir un élément pour visible. Vrai dans un navigateur ; à
   * désactiver seulement dans un DOM sans mise en page.
   */
  useLayout?: boolean;
}

export interface DescribeParams {
  /** Restreint la lecture à ce sous-arbre (la résolution de `within` revient à F3.2). */
  root?: Element;
  maxElements?: number;
}

export interface Perception {
  describe(params?: DescribeParams): UiSnapshot;
  /** Retrouve l'élément d'une `ref`, ou `STALE_REF` si l'écran a trop changé. */
  resolveRef(snapshotId: string, ref: string): RefResolution;
  /**
   * Rôle, nom accessible et masquage d'un élément, comme `describe` les calcule. `sensitive` : vrai
   * si l'élément est dans une zone `data-agent-sensitive` ; `hidden` : vrai s'il est caché (son nom
   * se calcule alors tout de même, pour pouvoir dire « présent mais masqué »).
   */
  inspect(element: Element, context?: { sensitive?: boolean; hidden?: boolean }): ElementIdentity;
  /** Une fenêtre (dialog, modale) est-elle ouverte ? Sans mémoriser d'instantané. */
  isDialogOpen(): boolean;
  /** Identifiant du dernier instantané lu, s'il y en a un. */
  lastSnapshotId(): string | undefined;
  /** `ref` d'un élément dans un instantané mémorisé. */
  refFor(snapshotId: string, element: Element): string | undefined;
}

export interface ElementIdentity {
  /** `null` si l'élément n'est ni interactif ni un repère. */
  role: string | null;
  /** `null` si masqué ou sans rôle. */
  name: string | null;
  masked: boolean;
}

const RISK_HINTS: readonly UiRiskHint[] = ['reversible', 'irreversible', 'sensitive'];
const MAX_NAME = 200;
const MAX_VALUE = 500;
const ELEMENT_NODE = 1;

function ariaBoolean(element: Element, attribute: string): boolean | undefined {
  const value = element.getAttribute(attribute);
  if (value === null) return undefined;
  return value === 'true';
}

function stateOf(element: Element, role: string): UiElementState {
  const state: UiElementState = {};
  const tag = element.tagName.toLowerCase();
  if (isInteractiveRole(role) || role === GENERIC_ROLE) state.disabled = isDisabled(element);

  if (['textbox', 'searchbox', 'combobox', 'listbox', 'spinbutton', 'slider'].includes(role)) {
    state.required =
      (element as HTMLInputElement).required === true || element.getAttribute('aria-required') === 'true';
    state.invalid = element.getAttribute('aria-invalid') === 'true';
    if ((element as HTMLInputElement).readOnly === true || element.getAttribute('aria-readonly') === 'true') {
      state.readonly = true;
    }
  }

  if (['checkbox', 'radio', 'switch', 'menuitemcheckbox', 'menuitemradio'].includes(role)) {
    const input = element as HTMLInputElement;
    if (tag === 'input') state.checked = input.indeterminate ? 'mixed' : input.checked;
    else {
      const aria = element.getAttribute('aria-checked');
      state.checked = aria === 'mixed' ? 'mixed' : aria === 'true';
    }
  }
  if (role === 'tab' || role === 'option' || role === 'treeitem') {
    state.selected =
      tag === 'option' ? (element as HTMLOptionElement).selected : (ariaBoolean(element, 'aria-selected') ?? false);
  }
  const expanded = ariaBoolean(element, 'aria-expanded');
  if (expanded !== undefined) state.expanded = expanded;
  else if (tag === 'summary' && element.parentElement?.tagName.toLowerCase() === 'details') {
    state.expanded = element.parentElement.hasAttribute('open');
  }
  const pressed = element.getAttribute('aria-pressed');
  if (pressed !== null) state.pressed = pressed === 'mixed' ? 'mixed' : pressed === 'true';
  if (role === 'heading') {
    const level = Number(element.getAttribute('aria-level') ?? (/^h[1-6]$/.test(tag) ? tag[1] : 0));
    if (level >= 1 && level <= 6) state.level = level;
  }
  return state;
}

/** Valeur lisible d'un champ ; `undefined` pour ce qui n'en a pas. */
function valueOf(element: Element, role: string): string | undefined {
  const tag = element.tagName.toLowerCase();
  if (tag === 'select') {
    const options = Array.from((element as HTMLSelectElement).selectedOptions);
    return clean(options.map((o) => o.label || o.textContent).join(', '), MAX_VALUE);
  }
  if (tag === 'input' || tag === 'textarea') return clean((element as HTMLInputElement).value, MAX_VALUE);
  if (role === 'slider' || role === 'spinbutton') return element.getAttribute('aria-valuenow') ?? undefined;
  if (role === 'textbox') return clean(element.textContent, MAX_VALUE); // contenteditable
  return undefined;
}

export function createPerception(options: PerceptionOptions = {}): Perception {
  const doc = options.document ?? globalThis.document;
  const frameId = options.frameId ?? 'main';
  const defaultMax = options.defaultMaxElements ?? 300;
  const hardMax = options.hardMaxElements ?? 1000;
  const maxNodes = options.maxNodes ?? 20_000;
  const useLayout = options.useLayout ?? true;
  const store = new SnapshotStore(options.keepSnapshots ?? 5);
  let counter = 0;
  let lastId: string | undefined;

  const win = (): Window => {
    const view = doc.defaultView;
    if (!view) throw new Error('perception : document sans fenêtre');
    return view;
  };

  const rectOf = (element: Element) => {
    const rect = element.getBoundingClientRect();
    return { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) };
  };

  /** Nom accessible, normalisé et borné. */
  const nameOf = (element: Element, role: string, hidden = false): string => {
    const computed = computeAccessibleName(element, hidden ? { hidden: true } : {});
    if (computed || !TEXT_AS_NAME_ROLES.has(role)) return clean(computed, MAX_NAME);
    return clean(element.textContent, MAX_NAME); // message d'état ou élément focalisable sans rôle
  };

  const identityOf = (element: Element, role: string, sensitiveZone: boolean, hidden = false): ElementIdentity => {
    const password =
      element.tagName.toLowerCase() === 'input' && (element.getAttribute('type') ?? '').toLowerCase() === 'password';
    // Une zone sensible : le texte qui s'y trouve ne se lit pas ; l'étiquette d'un champ si.
    const name = sensitiveZone && !isField(element, role) ? null : nameOf(element, role, hidden);
    return { role, name, masked: sensitiveZone || password };
  };

  const isDialog = (element: Element): boolean => {
    const role = element.getAttribute('role');
    if (role === 'dialog' || role === 'alertdialog') return true;
    if (element.getAttribute('aria-modal') === 'true') return true;
    return element.tagName.toLowerCase() === 'dialog' && element.hasAttribute('open');
  };

  function describe(params: DescribeParams = {}): UiSnapshot {
    const root = params.root ?? doc.body;
    if (!root || root.nodeType !== ELEMENT_NODE || !root.isConnected) {
      throw new RangeError('perception : racine absente de la page');
    }
    const max = Math.max(1, Math.min(params.maxElements ?? defaultMax, hardMax));
    const view = win();
    const snapshotId = `snap_${(++counter).toString(36)}${Math.random().toString(16).slice(2, 6)}`;
    const elements: UiElement[] = [];
    const entries = new Map<string, SnapshotEntry>();
    const active = deepActiveElement(doc);
    let focus: string | null = null;
    let dialogOpen = false;
    let truncated = false;
    let visited = 0;

    const retain = (element: Element, sensitiveZone: boolean): void => {
      const role = roleOf(element);
      if (!role) return;
      if (useLayout) {
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;
      }
      if (elements.length >= max) {
        truncated = true;
        return;
      }
      const field = isField(element, role);
      const { name, masked } = identityOf(element, role, sensitiveZone);
      const ref = `ref_${elements.length + 1}`;
      const item: UiElement = {
        ref,
        role,
        name,
        state: stateOf(element, role),
        visible: true,
        bounds: rectOf(element),
        declaredId: element.getAttribute('data-agent-id') || null,
        riskHint: RISK_HINTS.find((hint) => hint === element.getAttribute('data-agent-risk')) ?? null,
        frameId,
      };
      if (field) item.value = masked ? null : valueOf(element, role);
      if (masked) item.masked = true;
      elements.push(item);
      entries.set(ref, { element: new WeakRef(element), role, name: item.name });
      if (element === active) focus = ref;
    };

    const visit = (element: Element, sensitiveZone: boolean): void => {
      if (truncated) return;
      if (++visited > maxNodes) {
        truncated = true;
        return;
      }
      const tag = element.tagName.toLowerCase();
      if (SKIPPED_TAGS.has(tag)) return;
      if (element.hasAttribute('data-agent-overlay')) return;
      if ((element as HTMLElement).hidden || element.getAttribute('aria-hidden') === 'true') return;
      if (element.hasAttribute('inert')) return;
      const style = view.getComputedStyle(element);
      if (style.display === 'none') return;
      const rendered = style.visibility !== 'hidden' && style.visibility !== 'collapse';

      // Une fenêtre ouverte se sait même si elle est dans une zone interdite à l'agent.
      if (rendered && isDialog(element)) dialogOpen = true;
      if (element.hasAttribute('data-agent-forbidden')) return;

      const sensitive = sensitiveZone || element.hasAttribute('data-agent-sensitive');
      if (rendered) retain(element, sensitive);

      const closedDetails = tag === 'details' && !element.hasAttribute('open');
      for (const child of childrenOf(element)) {
        if (closedDetails && child.tagName.toLowerCase() !== 'summary') continue;
        visit(child, sensitive);
      }
    };

    visit(root, false);

    store.remember(snapshotId, entries);
    lastId = snapshotId;
    const route = `${doc.location.pathname}${doc.location.search}${doc.location.hash}`;
    return {
      snapshotId,
      route,
      title: clean(doc.title, MAX_NAME) || clean(doc.querySelector('h1')?.textContent, MAX_NAME),
      dialogOpen,
      focus,
      truncated,
      elements,
    };
  }

  function resolveRef(snapshotId: string, ref: string): RefResolution {
    return store.resolve(snapshotId, ref, (element) => {
      const role = roleOf(element);
      return { role, name: role ? nameOf(element, role) : null };
    });
  }

  function inspect(element: Element, context: { sensitive?: boolean; hidden?: boolean } = {}): ElementIdentity {
    const role = roleOf(element);
    if (!role) return { role: null, name: null, masked: false };
    return identityOf(element, role, context.sensitive === true, context.hidden === true);
  }

  function isDialogOpen(): boolean {
    const view = win();
    const shown = (element: Element): boolean => {
      for (let node: Element | null = element; node; node = node.parentElement) {
        if (hidesBranch(node, view)) return false;
      }
      return isRenderedStyle(element, view);
    };
    const candidates = doc.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]');
    return Array.from(candidates).some((el) => !el.closest(OVERLAY_SELECTOR) && shown(el));
  }

  return {
    describe,
    resolveRef,
    isDialogOpen,
    inspect,
    lastSnapshotId: () => lastId,
    refFor: (id, el) => store.refFor(id, el),
  };
}

/** Élément qui a le focus, y compris au fond d'un arbre d'ombre. */
function deepActiveElement(doc: Document): Element | null {
  let active: Element | null = doc.activeElement;
  while (active && (active as Element & { shadowRoot: ShadowRoot | null }).shadowRoot?.activeElement) {
    active = (active as Element & { shadowRoot: ShadowRoot }).shadowRoot.activeElement;
  }
  return active;
}
