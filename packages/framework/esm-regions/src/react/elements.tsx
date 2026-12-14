import React, { useCallback, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { type AssignedExtension } from '@egen-civitas/esm-extensions';
import { ExtensionSlot, useAssignedExtensions } from '@egen-civitas/esm-react-utils';
import { useRegions } from './context.js';

/**
 * Slot des éléments plaçables. Une app s'y attache et peut proposer sa place :
 * `{ "slot": "region-slot", "component": "…", "meta": { "region": { "parent": "topbar.tools", "order": 10 } } }`
 */
export const REGION_SLOT = 'region-slot';

export interface RegionElementMeta {
  parent?: string;
  order?: number;
}

const none = () => [] as AssignedExtension[];

const Mounted: React.FC<{ id: string; slot: string; state?: Record<string, unknown> }> = ({ id, slot, state }) => {
  const { host } = useRegions();
  const only = useCallback((all: AssignedExtension[]) => all.filter((e) => e.id === id), [id]);
  return createPortal(<ExtensionSlot name={slot} select={only} state={state} />, host(id));
};

/** Monte chaque extension UNE fois, puis l'arbre ne fait que déplacer son nœud. */
export const ExtensionElements: React.FC<{
  slot: string;
  state?: Record<string, unknown>;
  isAvailable?: (extension: AssignedExtension) => boolean;
}> = ({ slot, state, isAvailable }) => {
  const { system, tree, state: regions } = useRegions();
  const editing = !!regions.draft;
  const extensions = useAssignedExtensions(slot);
  const elements = useMemo(
    () =>
      extensions.map((extension) => {
        const meta = (extension.meta?.region ?? {}) as RegionElementMeta;
        return {
          id: extension.id,
          region: meta.parent,
          order: meta.order,
          label: extension.name,
          app: extension.moduleName,
        };
      }),
    [extensions],
  );
  useEffect(() => system.setElements(elements, slot), [system, elements, slot]);

  return (
    <>
      <ExtensionSlot name={slot} state={state} select={none} style={{ display: 'none' }} />
      {/* Seuls les éléments placés sont montés ; en édition, tous les placés restent visibles. */}
      {extensions
        .filter((e) => tree.index.has(`element:${e.id}`) && (editing || !isAvailable || isAvailable(e)))
        .map((extension) => (
          <Mounted key={extension.id} id={extension.id} slot={slot} state={state} />
        ))}
    </>
  );
};
