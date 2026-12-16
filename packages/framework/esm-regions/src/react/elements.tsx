import React, { useCallback, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { type AssignedExtension, COMPOSITION_SLOT } from '@egen-civitas/esm-extensions';
import { ExtensionSlot, useAssignedExtensions } from '@egen-civitas/esm-react-utils';
import { mergeDocuments } from '../layers.js';
import { sanitizeDocument } from '../schema.js';
import type { Settings } from '../types.js';
import { useRegions } from './context.js';

/**
 * Slot des éléments plaçables. Une app s'y attache et peut tout configurer :
 * `{ "slot": "region-slot", "component": "…", "meta": { "region": { "parent": "topbar.tools",
 *   "responsive": { "0-639": { "visibility": { "hidden": true } } } } } }`
 */
export const REGION_SLOT = COMPOSITION_SLOT;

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
  isAvailable?: (extension: AssignedExtension, settings: Settings) => boolean;
}> = ({ slot, state, isAvailable }) => {
  const { system, tree, state: regions } = useRegions();
  const editing = !!regions.draft;
  const extensions = useAssignedExtensions(slot);
  const elements = useMemo(() => extensions.map((e) => ({ id: e.id, label: e.name, app: e.moduleName })), [extensions]);
  useEffect(() => system.setElements(elements, slot), [system, elements, slot]);

  // Une app configure ses éléments et ses écrans dans `routes.json` : `meta.region` (réglages de l'élément, toutes
  // clés, `responsive` compris) et `meta.regions` (document : écrans, régions, éléments).
  const declared = useMemo(() => {
    const documents = extensions.map((extension) => {
      const { region, regions: fragment } = (extension.meta ?? {}) as { region?: object; regions?: object };
      const own = sanitizeDocument({ elements: region ? { [extension.id]: region } : {} });
      return mergeDocuments(sanitizeDocument(fragment), own);
    });
    return mergeDocuments(...documents);
  }, [extensions]);
  useEffect(() => system.propose(`apps:${slot}`, declared), [system, declared, slot]);

  return (
    <>
      <ExtensionSlot name={slot} state={state} select={none} style={{ display: 'none' }} />
      {/* Seuls les éléments placés sont montés ; en édition, tous les placés restent visibles. */}
      {extensions.map((extension) => {
        const node = tree.index.get(`element:${extension.id}`);
        if (!node || (!editing && isAvailable && !isAvailable(extension, node.settings))) return null;
        // `props` (configurables dans l'UI) sont reçues dans l'état de l'extension.
        return (
          <Mounted
            key={extension.id}
            id={extension.id}
            slot={slot}
            state={node.settings.props ? { ...state, ...node.settings.props } : state}
          />
        );
      })}
    </>
  );
};
