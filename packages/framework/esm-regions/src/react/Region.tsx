import React, { useLayoutEffect, useRef } from 'react';
import { sameTarget, type Target } from '../editor.js';
import { toStyle } from '../styles.js';
import type { TreeNode } from '../types.js';
import { useNodeContext, useRegions } from './context.js';

/** Masqué : reste monté (état, enfants) mais n'est pas affiché. En édition, estompé pour rester atteignable. */
const withHidden = (style: React.CSSProperties, node: TreeNode, editing: boolean): React.CSSProperties =>
  node.hidden ? (editing ? { ...style, opacity: 0.35 } : { ...style, display: 'none' }) : style;

function useMarks(target: Target, node: TreeNode, fallbackLabel?: string) {
  const { ui, editing, scope } = useNodeContext();
  const base = { 'data-region-scope': scope };
  if (!editing) return base;
  return {
    ...base,
    'data-region-hidden': node.hidden || undefined,
    'data-region-label': node.settings.name ?? fallbackLabel ?? target.id,
    'data-selected': ui.selection.some((s) => sameTarget(s, target)) || undefined,
    'data-hovered': sameTarget(ui.hover, target) || undefined,
  };
}

const ElementAnchor = React.memo<{ node: TreeNode; placed: boolean }>(({ node, placed }) => {
  const { host, elements, editing } = useNodeContext();
  const registered = elements.find((e) => e.id === node.id);
  const file = !!registered?.content;
  const ref = useRef<HTMLDivElement>(null);
  const marks = useMarks({ kind: 'element', id: node.id }, node, registered?.label);
  useLayoutEffect(() => {
    const element = host(node.id);
    if (ref.current && element.parentElement !== ref.current) ref.current.appendChild(element);
  });
  return (
    <div
      ref={ref}
      data-element-id={node.id}
      data-region-file={file || undefined}
      style={withHidden(toStyle(node.settings, placed), node, editing)}
      aria-hidden={node.hidden && !editing ? true : undefined}
      {...marks}
    />
  );
});
ElementAnchor.displayName = 'ElementAnchor';

const Node: React.FC<{ node: TreeNode; placed?: boolean; group?: string }> = React.memo(
  ({ node, placed = false, group }) => {
    const { editing } = useNodeContext();
    const marks = useMarks({ kind: 'region', id: node.id }, node);
    const { behavior, layout } = node.settings;
    const free = layout?.mode === 'free' || layout?.mode === 'absolute';
    // En édition, rien n'est replié : tout doit rester atteignable.
    const collapsed = !editing && !!behavior?.collapse;
    const children = node.children.map((child) =>
      child.kind === 'region' ? (
        <Node key={child.id} node={child} placed={free} />
      ) : (
        <ElementAnchor key={child.id} node={child} placed={free} />
      ),
    );
    return (
      <div
        data-region-id={node.id}
        data-region-group={group}
        data-region-empty={(editing && !node.children.length) || undefined}
        aria-label={node.settings.name}
        style={withHidden(toStyle(node.settings, placed), node, editing)}
        aria-hidden={node.hidden && !editing ? true : undefined}
        {...marks}
      >
        {collapsed ? (
          <details>
            <summary aria-label={node.settings.name ?? 'Menu'}>…</summary>
            {children}
          </details>
        ) : (
          children
        )}
      </div>
    );
  },
);
Node.displayName = 'RegionNode';

/** Affiche une région et tout ce qu'elle contient. `fallback` : tant qu'elle n'existe pas. */
export const RegionView: React.FC<{ id: string; fallback?: React.ReactNode }> = ({ id, fallback = null }) => {
  const node = useRegions().tree.index.get(`region:${id}`);
  return node ? <Node node={node} /> : <>{fallback}</>;
};

/**
 * Région déclarée à l'endroit où le code l'écrit (un composant enveloppé dans son conteneur) : elle s'affiche ICI tant
 * qu'elle n'a pas de parent dans l'arbre. Dès qu'elle est rangée sous un parent (réglage, interface), c'est le parent
 * qui l'affiche : jamais deux fois, et l'endroit d'origine se libère.
 */
export const RegionAnchor: React.FC<{ id: string; fallback?: React.ReactNode }> = ({ id, fallback = null }) => {
  const node = useRegions().tree.index.get(`region:${id}`);
  if (!node) return <>{fallback}</>;
  return node.parent ? null : <Node node={node} />;
};

/**
 * Les régions sans parent d'un préfixe (ex. les niveaux d'une barre posée dans un conteneur classique).
 * Une vue, pas un type : une région créée ou éphémère y apparaît d'elle-même.
 */
export const RegionGroup: React.FC<{ prefix: string }> = ({ prefix }) => (
  <>
    {useRegions()
      .tree.roots.filter((node) => node.id.startsWith(prefix))
      .map((node) => (
        <Node key={node.id} node={node} group={prefix} />
      ))}
  </>
);
