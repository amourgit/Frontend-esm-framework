import React, { useEffect, useRef } from 'react';
import { dropCommands, edgeZone, insertionIndex, isChordHeld, navigate, pickAt, select } from '../editor.js';
import type { Anchor, Direction, Drop, Point, Target } from '../editor.js';
import { nodeKey, pathTo } from '../tree.js';
import { matchesPattern } from '../patterns.js';
import type { TreeNode } from '../types.js';
import { useRegions } from './context.js';
import { createDragFeedback, DRAG_CSS, type DragFeedback, type Landing } from './drag-feedback.js';
import { setMotionOrigin } from './motion.js';

const ARROWS: Record<string, Direction> = {
  ArrowUp: 'parent',
  ArrowDown: 'child',
  ArrowRight: 'next',
  ArrowLeft: 'previous',
};

// Liserés discrets, aux couleurs du thème.
const CSS = `
[data-region-id][data-region-label]{outline:1px dashed var(--border,GrayText);outline-offset:-1px}
[data-region-label][data-hovered]{outline:2px solid var(--ring,Highlight);outline-offset:-2px}
[data-region-label][data-hovered]::after{content:attr(data-region-label);position:absolute;top:0;left:0;z-index:999;padding:0 .375rem;font:600 11px/1.5 system-ui,sans-serif;white-space:nowrap;pointer-events:none;background:var(--ring,Highlight);color:var(--background,Canvas)}
[data-region-empty]{min-height:1.5rem;min-width:3rem;outline:1px dashed var(--border,GrayText);outline-offset:-1px}
[data-region-label][data-selected]{outline:2px solid var(--ring,Highlight);outline-offset:-2px;box-shadow:inset 0 0 0 4px color-mix(in srgb,var(--ring,Highlight) 25%,transparent)}
[data-region-label][data-selected]::after{content:attr(data-region-label);position:absolute;top:0;left:0;z-index:999;padding:0 .375rem;font:600 11px/1.5 system-ui,sans-serif;white-space:nowrap;pointer-events:none;background:var(--ring,Highlight);color:var(--background,Canvas)}
[data-region-id][data-region-label]{cursor:grab;user-select:none;padding:.375rem}
[data-region-dragging] [data-region-editor-ui][data-region-scope]{opacity:.35;pointer-events:none}
[data-drop-target]{outline:2px dashed var(--ring,Highlight)!important;background-color:color-mix(in srgb,var(--ring,Highlight) 8%,transparent)!important}
[data-element-id],[data-region-drag]{cursor:grab;touch-action:none;user-select:none}
[data-element-id]:not([data-region-file])>*>*{pointer-events:none}
[data-element-id]:not([data-region-file]) [data-region-id],[data-element-id]:not([data-region-file]) [data-element-id]{pointer-events:auto}
${DRAG_CSS}`;

/**
 * Interactions d'édition, actives seulement pendant un brouillon. Tout ce qui est marqué
 * `data-region-editor-ui` (panneau, modal) garde son comportement normal.
 */
export const EditorController: React.FC<{ sortChord: string; newRegionPrefix: string }> = ({
  sortChord,
  newRegionPrefix,
}) => {
  const context = useRegions();
  const latest = useRef(context);
  latest.current = context;
  const active = !!context.state.draft;

  useEffect(() => {
    if (!active) return;
    const pressed = new Set<string>();
    let dragged: string | null = null;
    /** `target: null` : une région à créer. `grab` : point saisi dans le nœud, pour le placement libre. */
    let drag: {
      target: Target | null;
      x: number;
      y: number;
      grab: { x: number; y: number };
      moving: boolean;
    } | null = null;
    let feedback: DragFeedback | null = null;
    let marked: Element | null = null;
    let justDragged = false;

    const mark = (node: Element | null) => {
      marked?.removeAttribute('data-drop-target');
      marked = node;
      marked?.setAttribute('data-drop-target', '');
    };
    /** Zone de dépôt sous le pointeur (le tactile capture l'évènement : on interroge la position). */
    const under = (event: PointerEvent) =>
      document.elementFromPoint?.(event.clientX, event.clientY) ?? (event.target as Element);
    const elementOf = (node: { kind: Target['kind']; id: string }) =>
      document.querySelector(
        `[data-region-scope="${CSS_ESCAPE(latest.current.scope)}"][data-${node.kind}-id="${CSS_ESCAPE(node.id)}"]`,
      );
    const axisOf = (region: TreeNode): 'x' | 'y' =>
      region.settings.layout?.direction?.startsWith('column') ? 'y' : 'x';

    interface Found {
      node: Element | null;
      drop: Drop;
      landing: Landing;
      /** Ce qui va se passer, en toutes lettres. */
      text: string;
    }

    const dropAt = (from: Element, event: PointerEvent): Found | null => {
      if (!drag) return null;
      const { target } = drag;
      const { tree, scope } = latest.current;
      const zone = from.closest<HTMLElement>('[data-region-drop]');
      if (zone) {
        const to = zone.dataset.regionDrop === 'registry' ? 'registry' : 'new';
        // Au registre, seuls les éléments ; « nouvelle région » ne se dépose pas sur elle-même ni sur le panneau.
        const landing: Landing = { shape: 'box', rect: zone.getBoundingClientRect() };
        if (to === 'registry')
          return target?.kind === 'element' ? { node: zone, drop: { to }, landing, text: 'Masquer' } : null;
        if (!target || target.kind === 'region') return null;
        const drop: Drop = { to, parent: zone.dataset.regionParent || null };
        return { node: zone, drop, landing, text: 'Dans une nouvelle région' };
      }
      if (from.closest('[data-region-editor-ui]')) return null;
      let host = from.closest<HTMLElement>('[data-region-id]');
      if (!host || host.dataset.regionScope !== scope) return null;
      let region = tree.index.get(nodeKey('region', host.dataset.regionId!));
      if (!region) return null;
      // Une région ne se range ni dans elle-même ni dans ce qu'elle contient.
      if (target?.kind === 'region' && pathTo(tree, 'region', region.id).some((n) => n.id === target.id)) return null;

      const point = { x: event.clientX, y: event.clientY };
      const rect = host.getBoundingClientRect();
      const parent = region.parent ? tree.index.get(nodeKey('region', region.parent)) : undefined;
      const axis = parent ? axisOf(parent) : 'y';
      const zoneAt = edgeZone(rect, point, axis);
      const group = host.dataset.regionGroup;
      // À côté d'une région sans parent : seulement si le résultat reste affiché dans le même groupe.
      const rootAllowed =
        group !== undefined && (target ? target.kind === 'region' && target.id.startsWith(group) : true);
      const beside = zoneAt !== 'inside' && (parent ? true : rootAllowed);

      const container = beside ? (parent ?? null) : region;
      const moved = target ?? { kind: 'region' as const, id: newRegionPrefix };
      const current = target ? tree.index.get(nodeKey(target.kind, target.id)) : undefined;
      if (container && (!current || current.parent !== container.id)) {
        const accepts = container.settings.rules?.accepts;
        if (accepts && !accepts.some((pattern) => matchesPattern(pattern, moved.id))) return null;
      }
      if (current?.settings.rules?.keep && current.parent !== (container?.id ?? null)) return null;

      let anchor: Anchor | undefined;
      let position: Point | undefined;
      let landing: Landing | undefined;
      const free = container?.settings.layout?.mode === 'free' || container?.settings.layout?.mode === 'absolute';
      if (beside) {
        anchor = { kind: 'region', id: region.id, side: zoneAt as Anchor['side'] };
        landing = lineAt(rect, axis, anchor.side);
      } else if (free) {
        position = {
          x: `${Math.round(point.x - rect.left - host.clientLeft - drag.grab.x)}px`,
          y: `${Math.round(point.y - rect.top - host.clientTop - drag.grab.y)}px`,
        };
        const size = (target && elementOf(target)?.getBoundingClientRect()) || { width: 48, height: 24 };
        landing = {
          shape: 'box',
          rect: new DOMRect(point.x - drag.grab.x, point.y - drag.grab.y, size.width, size.height),
        };
      } else {
        const siblings = region.children.filter((c) => c.id !== target?.id);
        const rects = siblings.map((c) => elementOf(c)?.getBoundingClientRect() ?? new DOMRect(0, 0, 0, 0));
        const inner = axisOf(region);
        const index = insertionIndex(rects, point, inner);
        const next = siblings[index] ?? siblings[siblings.length - 1];
        if (next) {
          const side = index < siblings.length ? 'before' : 'after';
          anchor = { kind: next.kind, id: next.id, side };
          landing = lineAt(rects[Math.min(index, rects.length - 1)], inner, side);
        }
      }
      const into = container?.id ?? null;
      const drop: Drop = target
        ? { to: 'into', region: into, anchor, position }
        : { to: 'new', parent: into, anchor, position };
      const text = beside
        ? `${anchor!.side === 'before' ? 'Avant' : 'Après'} « ${nameOf({ kind: 'region', id: region.id })} »`
        : `Dans « ${nameOf({ kind: 'region', id: region.id })} »`;
      return {
        node: beside ? (parent ? elementOf(parent) : null) : host,
        drop,
        landing: landing ?? {
          shape: 'box',
          rect: new DOMRect(rect.left + 4, rect.top + 4, rect.width - 8, rect.height - 8),
        },
        text,
      };
    };

    const nameOf = (node: { kind: Target['kind']; id: string }) => {
      const { tree, state } = latest.current;
      return (
        tree.index.get(nodeKey(node.kind, node.id))?.settings.name ??
        (node.kind === 'element' ? state.elements.find((e) => e.id === node.id)?.label : undefined) ??
        node.id
      );
    };
    const labelOf = (target: Target | null) => (target ? nameOf(target) : 'Nouvelle région');
    const lineAt = (rect: DOMRect, axis: 'x' | 'y', side: Anchor['side']): Landing => {
      const along =
        (axis === 'x' ? rect.left : rect.top) + (side === 'after' ? rect[axis === 'x' ? 'width' : 'height'] : 0);
      return {
        shape: 'line',
        rect:
          axis === 'x'
            ? new DOMRect(along - 2, rect.top, 4, rect.height)
            : new DOMRect(rect.left, along - 2, rect.width, 4),
      };
    };

    const stopDrag = (outcome: 'keep' | 'cancel' = 'cancel') => {
      drag = null;
      mark(null);
      if (outcome === 'cancel') feedback?.cancel();
      feedback = null;
      document.documentElement.removeAttribute('data-region-dragging');
    };

    const isUi = (node: EventTarget | null) => node instanceof Element && !!node.closest('[data-region-editor-ui]');
    /** Région d'un AUTRE fournisseur : son contrôleur s'en charge. */
    const foreign = (node: EventTarget | null) => {
      const owner = node instanceof Element ? node.closest<HTMLElement>('[data-region-scope]') : null;
      return !!owner && owner.dataset.regionScope !== latest.current.scope;
    };
    // Dans un contenu écrit dans le code, boutons, liens et champs gardent leur rôle : on ne s'enferme pas dehors.
    const operable = (node: EventTarget | null) =>
      node instanceof Element &&
      !!node.closest('[data-region-file]') &&
      !!node.closest(
        'button,a,input,select,textarea,label,summary,[contenteditable],[role=button],[role=switch],[role=tab],[role=menuitem]',
      );
    const pick = (node: EventTarget | null) => (foreign(node) ? null : pickAt(node));
    const update = latest.current.setUi;
    const syncChord = () => {
      const sorting = isChordHeld(pressed, sortChord);
      update((ui) => (ui.sorting === sorting ? ui : { ...ui, sorting }));
    };
    /** La plus proche région, à partir du pointeur, qu'un tri peut déplacer. */
    const sortableAt = (from: Target | null): string | null => {
      const { tree } = latest.current;
      let node = from ? tree.index.get(nodeKey(from.kind, from.id)) : undefined;
      while (node) {
        const parent = node.parent ? tree.index.get(nodeKey('region', node.parent)) : undefined;
        if (node.kind === 'region' && (!parent || parent.settings.behavior?.sortable)) return node.id;
        node = parent;
      }
      return null;
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.type === 'keydown') pressed.add(event.code);
      else pressed.delete(event.code);
      syncChord();
      if (event.type !== 'keydown' || isUi(event.target)) return;
      const { ui, tree } = latest.current;
      const current = ui.selection[ui.selection.length - 1];
      const direction = ARROWS[event.key];
      if (event.key === 'Escape') {
        if (drag?.moving) {
          justDragged = true;
          stopDrag();
        } else update((u) => ({ ...u, selection: [] }));
      } else if (direction && current) {
        event.preventDefault();
        update((u) => ({ ...u, selection: [navigate(tree, current, direction)] }));
      }
    };
    const onBlur = () => {
      pressed.clear();
      dragged = null;
      stopDrag();
      syncChord();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (drag) {
        drag.moving ||= Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 5;
        if (drag.moving) {
          // Le panneau s'efface pour pouvoir déposer ce qu'il recouvre (les éléments gardent le registre).
          if (drag.target?.kind !== 'element') document.documentElement.setAttribute('data-region-dragging', '');
          const { target } = drag;
          feedback ??= createDragFeedback(target ? elementOf(target) : null, labelOf(target), drag);
          feedback.move(event.clientX, event.clientY);
          const found = dropAt(under(event), event);
          mark(found?.node ?? null);
          feedback.show(found?.landing ?? null, found?.text ?? 'Impossible ici');
          return;
        }
      }
      const hover = isUi(event.target) ? null : pick(event.target);
      update((ui) => (ui.hover?.id === hover?.id && ui.hover?.kind === hover?.kind ? ui : { ...ui, hover }));
    };
    const onPointerDown = (event: PointerEvent) => {
      const start = (target: Target | null, node?: Element | null) => {
        const rect = node?.getBoundingClientRect();
        const grab = rect ? { x: event.clientX - rect.left, y: event.clientY - rect.top } : { x: 0, y: 0 };
        drag = { target, x: event.clientX, y: event.clientY, grab, moving: false };
      };
      justDragged = false;
      // Clic principal seulement : le clic droit reste libre.
      if (event.button !== 0 || foreign(event.target) || operable(event.target)) return;
      // Source de glissement posée dans le panneau : `element:<id>`, `region:<id>` ou `new` (région à créer).
      const source = event.target instanceof Element ? event.target.closest('[data-region-drag]') : null;
      if (source) {
        event.preventDefault();
        const [kind, ...id] = source.getAttribute('data-region-drag')!.split(':');
        if (kind === 'new') start(null);
        else if (kind === 'element' || kind === 'region') start({ kind, id: id.join(':') });
        return;
      }
      const target = pick(event.target);
      if (!target || isUi(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      if (latest.current.ui.sorting) dragged = sortableAt(target);
      else start(target, elementOf(target));
    };
    const onPointerUp = (event: PointerEvent) => {
      const current = drag;
      if (current?.moving) {
        justDragged = true;
        const found = dropAt(under(event), event);
        const commands = found
          ? dropCommands(current.target, found.drop, newRegionPrefix, latest.current.ui.screen)
          : [];
        if (!commands.length) {
          stopDrag();
          return;
        }
        const created = commands.find((command) => command.type === 'create');
        const moved = created?.type === 'create' ? ({ kind: 'region', id: created.id } as const) : current.target!;
        // Le nœud repart de l'endroit où on l'a lâché.
        const { system, viewport, scope } = latest.current;
        const dropped = feedback?.accept();
        if (dropped) setMotionOrigin(scope, nodeKey(moved.kind, moved.id), dropped);
        stopDrag('keep');
        const result = system.execute(commands, viewport);
        if (result.ok && created) update((u) => ({ ...u, selection: [moved] }));
        return;
      }
      stopDrag('keep');
      const id = dragged;
      dragged = null;
      const { tree, system } = latest.current;
      const node = id ? tree.index.get(nodeKey('region', id)) : undefined;
      if (!node) return;
      const parent = node.parent ? tree.index.get(nodeKey('region', node.parent)) : undefined;
      const siblings = (parent?.children ?? tree.roots).filter((s) => s !== node && s.kind === 'region');
      const rects = siblings.map((s) =>
        document.querySelector(`[data-region-id="${CSS_ESCAPE(s.id)}"]`)!.getBoundingClientRect(),
      );
      const horizontal = !!parent && !parent.settings.layout?.direction?.startsWith('column');
      const at = insertionIndex(rects, { x: event.clientX, y: event.clientY }, horizontal ? 'x' : 'y');
      const all = (parent?.children ?? tree.roots).filter((s) => s !== node);
      const index = at < siblings.length ? all.indexOf(siblings[at]) : all.length;
      const { ui, viewport } = latest.current;
      system.execute(
        { type: 'move', kind: 'region', id: node.id, parent: node.parent, index, screen: ui.screen },
        viewport,
      );
    };
    const onClick = (event: MouseEvent) => {
      if (justDragged) {
        justDragged = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const target = isUi(event.target) || operable(event.target) ? null : pick(event.target);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      const additive = event.shiftKey || event.metaKey;
      update((ui) => ({ ...ui, selection: select(ui.selection, target, additive) }));
    };

    const listeners: Array<[string, (event: any) => void]> = [
      ['keydown', onKey],
      ['keyup', onKey],
      ['blur', onBlur],
      ['pointermove', onPointerMove],
      ['pointerdown', onPointerDown],
      ['pointerup', onPointerUp],
      ['pointercancel', onBlur],
      ['click', onClick],
    ];
    listeners.forEach(([name, fn]) => window.addEventListener(name, fn, true));
    return () => {
      listeners.forEach(([name, fn]) => window.removeEventListener(name, fn, true));
      stopDrag();
      update(() => ({ selection: [], hover: null, sorting: false }));
    };
  }, [active, sortChord, newRegionPrefix]);

  return active ? <style>{CSS}</style> : null;
};

const CSS_ESCAPE = (id: string) => id.replace(/["\\]/g, '\\$&');
