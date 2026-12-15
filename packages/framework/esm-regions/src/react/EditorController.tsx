import React, { useEffect, useRef } from 'react';
import { dropCommands, insertionIndex, isChordHeld, navigate, pickAt, select } from '../editor.js';
import type { Direction, Drop, Target } from '../editor.js';
import { nodeKey } from '../tree.js';
import { useRegions } from './context.js';

const ARROWS: Record<string, Direction> = {
  ArrowUp: 'parent',
  ArrowDown: 'child',
  ArrowRight: 'next',
  ArrowLeft: 'previous',
};

// Liserés discrets, aux couleurs du thème.
const CSS = `
[data-region-label][data-hovered]{outline:2px solid var(--ring,Highlight);outline-offset:-2px}
[data-region-label][data-hovered]::after{content:attr(data-region-label);position:absolute;top:0;left:0;z-index:999;padding:0 .375rem;font:600 11px/1.5 system-ui,sans-serif;white-space:nowrap;pointer-events:none;background:var(--ring,Highlight);color:var(--background,Canvas)}
[data-region-empty]{min-height:1.5rem;min-width:3rem}
[data-drop-target]{outline:2px dashed var(--ring,Highlight)!important;background-color:color-mix(in srgb,var(--ring,Highlight) 8%,transparent)!important}
[data-element-id],[data-region-drag]{cursor:grab;touch-action:none;user-select:none}
[data-element-id]:not([data-region-file])>*>*{pointer-events:none}
`;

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
    let drag: { target: Target; x: number; y: number; moving: boolean } | null = null;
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
    const dropAt = (node: Element, event: PointerEvent): { node: Element; drop: Drop } | null => {
      const zone = node.closest<HTMLElement>('[data-region-drop]');
      if (zone) {
        const to = zone.dataset.regionDrop === 'registry' ? 'registry' : 'new';
        return {
          node: zone,
          drop: to === 'registry' ? { to } : { to, parent: zone.dataset.regionParent || null },
        };
      }
      const host = node.closest<HTMLElement>('[data-region-id]');
      const region = host ? latest.current.tree.index.get(nodeKey('region', host.dataset.regionId!)) : undefined;
      if (!host || !region) return null;
      const others = region.children.filter((c) => c.id !== drag?.target.id);
      const rects = others.map(
        (c) =>
          document.querySelector(`[data-${c.kind}-id="${CSS_ESCAPE(c.id)}"]`)?.getBoundingClientRect() ?? {
            left: 0,
            top: 0,
            width: 0,
            height: 0,
          },
      );
      const axis = region.settings.layout?.direction?.startsWith('column') ? 'y' : 'x';
      const at = insertionIndex(rects, { x: event.clientX, y: event.clientY }, axis);
      return { node: host, drop: { to: 'into', region: region.id, index: at } };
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
      if (event.key === 'Escape') update((u) => ({ ...u, selection: [] }));
      else if (direction && current) {
        event.preventDefault();
        update((u) => ({ ...u, selection: [navigate(tree, current, direction)] }));
      }
    };
    const onBlur = () => {
      pressed.clear();
      dragged = null;
      drag = null;
      mark(null);
      syncChord();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (drag) {
        drag.moving ||= Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 5;
        if (drag.moving) mark(dropAt(under(event), event)?.node ?? null);
      }
      const hover = isUi(event.target) ? null : pick(event.target);
      update((ui) => (ui.hover?.id === hover?.id && ui.hover?.kind === hover?.kind ? ui : { ...ui, hover }));
    };
    const onPointerDown = (event: PointerEvent) => {
      const start = (target: Target) => (drag = { target, x: event.clientX, y: event.clientY, moving: false });
      justDragged = false;
      // Clic principal seulement : le clic droit reste libre.
      if (event.button !== 0 || foreign(event.target) || operable(event.target)) return;
      // Source de glissement posée dans le panneau : `data-region-drag="element:<id>"`.
      const source = event.target instanceof Element ? event.target.closest('[data-region-drag]') : null;
      if (source) {
        event.preventDefault();
        const [kind, ...id] = source.getAttribute('data-region-drag')!.split(':');
        if (kind === 'element' || kind === 'region') start({ kind, id: id.join(':') });
        return;
      }
      const target = pick(event.target);
      if (!target || isUi(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      if (latest.current.ui.sorting) dragged = sortableAt(target);
      else if (target.kind === 'element') start(target);
    };
    const onPointerUp = (event: PointerEvent) => {
      const current = drag;
      drag = null;
      mark(null);
      if (current?.moving) {
        justDragged = true;
        drag = current;
        const found = dropAt(under(event), event);
        drag = null;
        if (found) {
          const { system, ui, viewport } = latest.current;
          system.execute(dropCommands(current.target, found.drop, newRegionPrefix, ui.screen), viewport);
        }
        return;
      }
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
      ['click', onClick],
    ];
    listeners.forEach(([name, fn]) => window.addEventListener(name, fn, true));
    return () => {
      listeners.forEach(([name, fn]) => window.removeEventListener(name, fn, true));
      update(() => ({ selection: [], hover: null, sorting: false }));
    };
  }, [active, sortChord, newRegionPrefix]);

  return active ? <style>{CSS}</style> : null;
};

const CSS_ESCAPE = (id: string) => id.replace(/["\\]/g, '\\$&');
