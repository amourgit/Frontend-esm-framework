/**
 * Résolution des cibles (étape F3.2, architecture §13.4) : un descripteur `Target` devient **un**
 * élément, ou une erreur qui dit pourquoi.
 *
 * Règles :
 *  - critères essayés dans l'ordre `declaredId`, `ref`, `role`+`name`, `label`, `text` ; le premier
 *    qui trouve un élément visible décide, les suivants servent de repli ;
 *  - le résultat est **unique** : plusieurs éléments visibles donnent `AMBIGUOUS_TARGET` et la liste
 *    des candidats, jamais « le premier » ; `nth` (à partir de 0) est le seul départage ;
 *  - une recherche **incomplète** (page trop grande) ne prouve pas l'unicité : elle ne réussit pas ;
 *  - un élément trouvé mais caché, désactivé ou recouvert donne `NOT_INTERACTABLE` et sa raison ;
 *  - la zone `data-agent-forbidden` n'est jamais explorée, le texte d'une zone sensible jamais lu.
 */
import { ERROR_CODES } from '@egen-civitas/esm-agent-protocol';
import type { ErrorCode, Target } from '@egen-civitas/esm-agent-protocol';
import { clean, isRenderedStyle } from '../perception/dom.js';
import type { Perception } from '../perception/perception.js';
import { isInteractiveRole, roleOf } from '../perception/roles.js';
import { checkActionable } from './actionability.js';
import type { Actionability, Covering, NotInteractableReason } from './actionability.js';
import { createNormalizer } from './normalize.js';
import type { Normalizer } from './normalize.js';
import { collectPool } from './pool.js';
import type { Pool, PoolItem } from './pool.js';

export interface TargetResolverOptions {
  perception: Perception;
  document?: Document;
  /** Cadre de ce moteur. Par défaut `main`. */
  frameId?: string;
  /** Langue de l'interface. Par défaut celle de `<html lang>`. */
  locale?: string;
  /** Exiger une mise en page (vrai dans un navigateur ; faux seulement dans un DOM de test). */
  useLayout?: boolean;
  /** Nœuds parcourus au plus. 20 000. */
  maxNodes?: number;
  /** Candidats détaillés dans une erreur. 10. */
  maxCandidates?: number;
}

export type TargetVia = 'declaredId' | 'ref' | 'role+name' | 'label' | 'text';

export interface TargetCandidate {
  /** Valable dans `snapshotId` de l'erreur ; absente si l'élément n'est pas dans un instantané. */
  ref?: string;
  role: string | null;
  name: string | null;
  declaredId: string | null;
  visible: boolean;
}

export interface TargetFound {
  ok: true;
  element: Element;
  via: TargetVia;
  /** Seulement pour `resolve` : le centre est hors de la fenêtre, défiler avant d'agir. */
  needsScroll?: boolean;
}

export interface TargetFailure {
  ok: false;
  code: Extract<
    ErrorCode,
    'TARGET_NOT_FOUND' | 'AMBIGUOUS_TARGET' | 'NOT_INTERACTABLE' | 'STALE_REF' | 'INPUT_INVALID'
  >;
  message: string;
  retryable: boolean;
  reason?: NotInteractableReason;
  coveredBy?: Covering;
  candidates?: TargetCandidate[];
  /** Nombre réel de candidats (la liste peut être plus courte). */
  totalCandidates?: number;
  /** Instantané qui donne leur `ref` aux candidats. */
  snapshotId?: string;
  /** Éléments au nom voisin, pour aider l'agent à corriger sa demande (jamais utilisés d'office). */
  suggestions?: TargetCandidate[];
}

export type TargetResult = TargetFound | TargetFailure;

export interface TargetResolver {
  /** Trouve l'élément unique, sans juger s'il est actionnable. */
  locate(target: Target): TargetResult;
  /** `locate`, puis l'actionnabilité : visible, activé, non recouvert. */
  resolve(target: Target): TargetResult;
  check(element: Element): Actionability;
}

const FIELD_ROLES: ReadonlySet<string> = new Set([
  'textbox',
  'searchbox',
  'combobox',
  'listbox',
  'spinbutton',
  'slider',
  'checkbox',
  'radio',
  'switch',
]);

const REASON_TEXT: Record<NotInteractableReason, string> = {
  detached: 'L’élément n’est plus dans la page',
  hidden: 'L’élément est présent mais masqué',
  disabled: 'L’élément est désactivé',
  covered: 'L’élément est recouvert par un autre',
};

const TEXT_MAX = 2000;

export function createTargetResolver(options: TargetResolverOptions): TargetResolver {
  const { perception } = options;
  const doc = options.document ?? globalThis.document;
  const frameId = options.frameId ?? 'main';
  const useLayout = options.useLayout ?? true;
  const maxNodes = options.maxNodes ?? 20_000;
  const maxCandidates = options.maxCandidates ?? 10;
  const normalizer = (): Normalizer => createNormalizer(options.locale ?? (doc.documentElement.lang || undefined));
  const view = (): Window => doc.defaultView as Window;

  const fail = (code: TargetFailure['code'], message: string, extra: Partial<TargetFailure> = {}): TargetFailure => ({
    ok: false,
    code,
    message,
    retryable: ERROR_CODES[code].retryable === 'yes',
    ...extra,
  });

  const isVisible = (item: PoolItem): boolean => {
    if (item.hidden) return false;
    if (!useLayout) return true;
    const rect = item.element.getBoundingClientRect();
    return rect.width !== 0 || rect.height !== 0;
  };

  function candidateOf(item: PoolItem, snapshotId?: string): TargetCandidate {
    const { role, name } = perception.inspect(item.element, { sensitive: item.sensitive, hidden: item.hidden });
    const ref = snapshotId ? perception.refFor(snapshotId, item.element) : undefined;
    return {
      ...(ref ? { ref } : {}),
      role,
      name,
      declaredId: item.element.getAttribute('data-agent-id') || null,
      visible: isVisible(item),
    };
  }

  /** Texte d'une étiquette sans les contrôles qu'elle contient (sinon les options d'une liste en font partie). */
  function labelText(label: Element): string {
    const copy = label.cloneNode(true) as Element;
    copy.querySelectorAll('input, select, textarea, button').forEach((control) => control.remove());
    return clean(copy.textContent, TEXT_MAX);
  }

  function labelsOf(element: Element): string[] {
    const texts: string[] = [];
    const aria = element.getAttribute('aria-label');
    if (aria) texts.push(aria);
    for (const id of (element.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean)) {
      const target = doc.getElementById(id);
      if (target) texts.push(clean(target.textContent, TEXT_MAX));
    }
    const labels = (element as HTMLInputElement).labels;
    if (labels) texts.push(...Array.from(labels).map(labelText));
    else {
      const wrapping = element.closest('label');
      if (wrapping) texts.push(labelText(wrapping));
      const id = element.getAttribute('id');
      if (id) {
        doc.querySelectorAll('label[for]').forEach((l) => {
          if (l.getAttribute('for') === id) texts.push(labelText(l));
        });
      }
    }
    return texts;
  }

  /** Texte visible de chaque élément du périmètre, sans le texte caché ni sensible. */
  function textIndex(pool: Pool): Map<Element, string> {
    const index = new Map<Element, string>();
    const known = new Set(pool.items.map((i) => i.element));
    for (let i = pool.items.length - 1; i >= 0; i--) {
      const { element, hidden, sensitive } = pool.items[i];
      if (hidden || sensitive) {
        index.set(element, '');
        continue;
      }
      let text = '';
      element.childNodes.forEach((node) => {
        if (node.nodeType === 3) text += ` ${node.textContent ?? ''}`;
        else if (known.has(node as Element)) text += ` ${index.get(node as Element) ?? ''}`;
      });
      const shadow = (element as Element & { shadowRoot: ShadowRoot | null }).shadowRoot;
      shadow?.childNodes.forEach((node) => {
        if (known.has(node as Element)) text += ` ${index.get(node as Element) ?? ''}`;
      });
      index.set(element, clean(text, TEXT_MAX));
    }
    return index;
  }

  /** Où chercher : l'application demandée, sinon toute la page. */
  function baseRoot(target: Target): Element | TargetFailure {
    if (!target.appId) return doc.body;
    const found = Array.from(doc.querySelectorAll('[data-agent-app], [id^="single-spa-application:"]')).find(
      (el) => el.getAttribute('data-agent-app') === target.appId || el.id === `single-spa-application:${target.appId}`,
    );
    return found ?? fail('TARGET_NOT_FOUND', `Application « ${target.appId} » absente de l’écran`);
  }

  function routeMatches(route: string): boolean {
    const here = `${doc.location.pathname}${route.includes('?') ? doc.location.search : ''}`;
    return route.endsWith('*') ? here.startsWith(route.slice(0, -1)) : here === route;
  }

  function validate(target: unknown): TargetFailure | undefined {
    const t = target as Record<string, unknown> | null;
    if (!t || typeof t !== 'object') return fail('INPUT_INVALID', 'Cible : objet attendu');
    for (const key of ['declaredId', 'ref', 'role', 'name', 'label', 'text', 'appId', 'frameId', 'route']) {
      if (t[key] !== undefined && (typeof t[key] !== 'string' || (t[key] as string).length === 0)) {
        return fail('INPUT_INVALID', `Cible : « ${key} » doit être un texte non vide`);
      }
    }
    if (t.nth !== undefined && !(Number.isInteger(t.nth) && (t.nth as number) >= 0)) {
      return fail('INPUT_INVALID', 'Cible : « nth » doit être un entier à partir de 0');
    }
    if (!['declaredId', 'ref', 'role', 'name', 'label', 'text'].some((key) => t[key] !== undefined)) {
      return fail('INPUT_INVALID', 'Cible : au moins un critère (declaredId, ref, role, name, label, text)');
    }
    return undefined;
  }

  function locateIn(target: Target, base: Element): TargetResult {
    const invalid = validate(target);
    if (invalid) return invalid;
    if (target.frameId && target.frameId !== frameId) {
      return fail('TARGET_NOT_FOUND', `Cadre « ${target.frameId} » : ce moteur est celui du cadre « ${frameId} »`);
    }
    if (target.route && !routeMatches(target.route)) {
      return fail('TARGET_NOT_FOUND', `L’écran n’est pas à la route « ${target.route} »`);
    }

    let root = base;
    if (target.within) {
      const inner = locateIn(target.within, base);
      if (!inner.ok) return { ...inner, message: `within : ${inner.message}` };
      root = inner.element;
    }

    const pool = collectPool(root, view(), maxNodes);
    const items = pool.items.filter((item) => item.element !== root);
    const normalize = normalizer();
    let texts: Map<Element, string> | undefined;
    let staleRef: TargetFailure | undefined;
    let hiddenFound: PoolItem | undefined;

    const decide = (matches: PoolItem[], via: TargetVia): TargetResult | undefined => {
      const visible = matches.filter(isVisible);
      if (!visible.length) {
        hiddenFound ??= matches[0];
        return undefined;
      }
      if (pool.truncated) {
        return fail('AMBIGUOUS_TARGET', 'Recherche incomplète (page trop grande) : restreindre avec « within »');
      }
      if (target.nth !== undefined) {
        const chosen = visible[target.nth];
        return chosen
          ? { ok: true, element: chosen.element, via }
          : fail('TARGET_NOT_FOUND', `« nth » = ${target.nth} : seulement ${visible.length} candidat(s)`);
      }
      if (visible.length === 1) return { ok: true, element: visible[0].element, via };
      const snapshot = perception.describe({ root, maxElements: 1000 });
      return fail('AMBIGUOUS_TARGET', `${visible.length} éléments conviennent : préciser (ref, within ou nth)`, {
        candidates: visible.slice(0, maxCandidates).map((item) => candidateOf(item, snapshot.snapshotId)),
        totalCandidates: visible.length,
        snapshotId: snapshot.snapshotId,
      });
    };

    const steps: Array<[TargetVia, () => PoolItem[] | undefined]> = [];
    if (target.declaredId !== undefined) {
      steps.push([
        'declaredId',
        () => items.filter((i) => i.element.getAttribute('data-agent-id') === target.declaredId),
      ]);
    }
    if (target.ref !== undefined) {
      steps.push([
        'ref',
        () => {
          const snapshotId = perception.lastSnapshotId();
          const found = snapshotId ? perception.resolveRef(snapshotId, target.ref as string) : undefined;
          if (!found?.ok) {
            staleRef = fail('STALE_REF', found?.message ?? 'Aucun écran lu : lire l’écran d’abord');
            return undefined;
          }
          return items.filter((i) => i.element === found.element);
        },
      ]);
    }
    if (target.role !== undefined || target.name !== undefined) {
      const role = target.role?.toLowerCase();
      const name = target.name === undefined ? undefined : normalize(target.name);
      steps.push([
        'role+name',
        () =>
          items.filter((item) => {
            if (role !== undefined && roleOf(item.element) !== role) return false;
            const identity = perception.inspect(item.element, { sensitive: item.sensitive, hidden: item.hidden });
            if (!identity.role) return false;
            return name === undefined || (identity.name !== null && normalize(identity.name) === name);
          }),
      ]);
    }
    if (target.label !== undefined) {
      const wanted = normalize(target.label);
      steps.push([
        'label',
        () =>
          items.filter((item) => {
            const role = roleOf(item.element);
            return (
              role !== null && FIELD_ROLES.has(role) && labelsOf(item.element).some((l) => normalize(l) === wanted)
            );
          }),
      ]);
    }
    if (target.text !== undefined) {
      const wanted = normalize(target.text);
      steps.push([
        'text',
        () => {
          texts ??= textIndex(pool);
          const has = (el: Element): boolean => normalize(texts?.get(el) ?? '').includes(wanted);
          const deepest = items.filter(
            (item) => has(item.element) && !Array.from(item.element.children).some((child) => has(child)),
          );
          // Le texte d'un bouton est dans un `<span>` : on vise le bouton, pas son enveloppe.
          const byElement = new Map<Element, PoolItem>(items.map((i) => [i.element, i]));
          const picked = new Map<Element, PoolItem>();
          for (const item of deepest) {
            let holder: Element | null = item.element;
            while (holder && !(isInteractiveRole(roleOf(holder) ?? '') && byElement.has(holder))) {
              holder = holder === root ? null : holder.parentElement;
            }
            const chosen = holder ? (byElement.get(holder) as PoolItem) : item;
            picked.set(chosen.element, chosen);
          }
          return [...picked.values()];
        },
      ]);
    }

    for (const [via, run] of steps) {
      const matches = run();
      if (!matches?.length) continue;
      const decision = decide(matches, via);
      if (decision) return decision;
    }

    if (hiddenFound) {
      return fail('NOT_INTERACTABLE', REASON_TEXT.hidden, { reason: 'hidden', candidates: [candidateOf(hiddenFound)] });
    }
    if (staleRef) return staleRef;
    const suggestions = suggest(target, items, normalize);
    return fail(
      'TARGET_NOT_FOUND',
      pool.truncated
        ? 'Aucun élément trouvé, mais la recherche est incomplète (page trop grande)'
        : 'Aucun élément ne correspond',
      suggestions.length ? { suggestions } : {},
    );
  }

  /** Éléments dont le nom contient celui demandé : de quoi corriger une demande, pas de quoi agir. */
  function suggest(target: Target, items: PoolItem[], normalize: Normalizer): TargetCandidate[] {
    const wanted = normalize(target.name ?? target.label ?? '');
    if (!wanted) return [];
    return items
      .filter((item) => {
        const { name } = perception.inspect(item.element, { sensitive: item.sensitive, hidden: item.hidden });
        return name !== null && normalize(name).includes(wanted) && isVisible(item);
      })
      .slice(0, 5)
      .map((item) => candidateOf(item));
  }

  function locate(target: Target): TargetResult {
    const invalid = validate(target);
    if (invalid) return invalid;
    const root = baseRoot(target);
    if (!('tagName' in root)) return root;
    return locateIn(target, root);
  }

  function check(element: Element): Actionability {
    return checkActionable(element, { document: doc, useLayout, hidden: hiddenByStyle(element) });
  }

  /** Caché par lui-même ou par un ancêtre, au moment où l'on demande. */
  function hiddenByStyle(element: Element): boolean {
    for (let node: Element | null = element; node; node = node.parentElement) {
      if ((node as HTMLElement).hidden || node.getAttribute('aria-hidden') === 'true' || node.hasAttribute('inert'))
        return true;
      if (view().getComputedStyle(node).display === 'none') return true;
    }
    return !isRenderedStyle(element, view());
  }

  function resolve(target: Target): TargetResult {
    const found = locate(target);
    if (!found.ok) return found;
    const verdict = check(found.element);
    if (!verdict.ok) {
      return fail('NOT_INTERACTABLE', REASON_TEXT[verdict.reason], {
        reason: verdict.reason,
        ...(verdict.coveredBy ? { coveredBy: verdict.coveredBy } : {}),
      });
    }
    return { ...found, needsScroll: verdict.needsScroll };
  }

  return { locate, resolve, check };
}
