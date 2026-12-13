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

const Mounted: React.FC<{ id: string; slot: string }> = ({ id, slot }) => {
  const { host } = useRegions();
  const only = useCallback((all: AssignedExtension[]) => all.filter((e) => e.id === id), [id]);
  return createPortal(<ExtensionSlot name={slot} select={only} />, host(id));
};

/** Monte chaque extension UNE fois, puis l'arbre ne fait que déplacer son nœud. */
export const ExtensionElements: React.FC<{ slot: string }> = ({ slot }) => {
  const { system, tree } = useRegions();
  const extensions = useAssignedExtensions(slot);
  const elements = useMemo(
    () =>
      extensions.map((extension) => {
        const meta = (extension.meta?.region ?? {}) as RegionElementMeta;
        return { id: extension.id, region: meta.parent, order: meta.order };
      }),
    [extensions],
  );
  useEffect(() => system.setElements(elements), [system, elements]);

  return (
    <>
      {extensions
        .filter((extension) => tree.index.has(`element:${extension.id}`))
        .map((extension) => (
          <Mounted key={extension.id} id={extension.id} slot={slot} />
        ))}
    </>
  );
};
