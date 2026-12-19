import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { AssignedExtension } from '@egen-civitas/esm-extensions';
import { getRegionSystem, type RegionSystem } from '../system.js';
import { editModeStore, useEditModeStore } from '../edit-mode.js';
import { PanelHost } from './PanelHost.js';
import { screenRange, screenViewport } from '../screens.js';
import type { ResolvedTree } from '../tree.js';
import type { Settings, Viewport } from '../types.js';
import { type EditorUi, IDLE_UI, NodeContext, RegionsContext, useRegionState } from './context.js';
import { EditorController } from './EditorController.js';
import { LayoutMotion } from './motion.js';
import { useCompositions } from './compositions.js';
import { useRouteRules, usePageHosts } from './pages.js';
import { getPageHost } from '@egen-civitas/esm-extensions';
import { ExtensionElements, REGION_SLOT } from './elements.js';

const viewportNow = () => (typeof window === 'undefined' ? '1280x800' : `${window.innerWidth}x${window.innerHeight}`);
const onResize = (listener: () => void) => {
  window.addEventListener('resize', listener);
  return () => window.removeEventListener('resize', listener);
};

export interface RegionsProviderProps {
  system?: RegionSystem;
  /** Slot des éléments (`null` : aucune extension montée par ce fournisseur). */
  elementSlot?: string | null;
  /** État transmis aux extensions placées. */
  elementState?: Record<string, unknown>;
  /** Filtre d'affichage (ex. app active) ; sans effet pendant l'édition. */
  isElementAvailable?: (extension: AssignedExtension, settings: Settings) => boolean;
  /** Préfixe des régions créées en déposant sur « nouvelle région ». */
  newRegionPrefix?: string;
  /** « Voir comme » : prévisualise une autre taille d'écran. */
  preview?: Viewport;
  /** Raccourci maintenu pour trier à la souris. */
  sortChord?: string;
  /** Panneau de ce fournisseur ; par défaut celui enregistré par `registerRegionPanel`. */
  panel?: React.ComponentType;
  children: React.ReactNode;
}

export const RegionsProvider: React.FC<RegionsProviderProps> = ({
  system = getRegionSystem(),
  elementSlot = REGION_SLOT,
  preview,
  sortChord = 'Control+AltLeft',
  elementState,
  isElementAvailable,
  newRegionPrefix = 'region.',
  panel,
  children,
}) => {
  const raw = useRegionState(system);
  useCompositions(system);
  usePageHosts(system);
  useRouteRules(system);
  const scope = useId();
  const editMode = useEditModeStore();
  // En édition, un brouillon est ouvert d'office. Hors édition, il est conservé mais pas appliqué.
  useEffect(() => {
    if (editMode.active && !raw.draft && raw.context.user) void system.edit('user');
  }, [system, editMode.active, raw.draft, raw.context]);
  const state = useMemo(() => (editMode.active ? raw : { ...raw, draft: null }), [raw, editMode.active]);
  const size = useSyncExternalStore(onResize, viewportNow, viewportNow);
  const [ui, setUi] = useState<EditorUi>({ selection: [], hover: null, sorting: false });
  const editedScreen = state.draft && ui.screen ? ui.screen : undefined;
  const viewport = useMemo(() => {
    const [width, height] = size.split('x').map(Number);
    const measured = preview ?? { width, height };
    const range = editedScreen ? screenRange(editedScreen, system.screens(state)) : null;
    return range ? screenViewport(range, measured) : measured;
  }, [size, preview, editedScreen, system, state]);
  const [now, expire] = useReducer(() => Date.now(), Date.now());
  // Chaque arbre repart du précédent : les nœuds inchangés gardent leur identité (voir `ResolveOptions.previous`).
  const lastTree = useRef<ResolvedTree | undefined>(undefined);
  const tree = useMemo(() => {
    const next = system.resolve(
      { viewport, now: Date.now(), includeHidden: false, keepHidden: true, previous: lastTree.current },
      state,
    );
    lastTree.current = next;
    return next;
  }, [system, state, viewport, now]);

  // Régions éphémères : un seul minuteur, sur la prochaine expiration.
  useEffect(() => {
    if (tree.nextExpiry === undefined) return;
    const timer = setTimeout(expire, Math.min(tree.nextExpiry - Date.now() + 10, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [tree.nextExpiry]);

  // Un seul panneau dans l'application : sélectionner ici retire la sélection ailleurs.
  // Dépendre du CONTENU de la sélection, jamais du tableau : tant qu'une mise à jour moins prioritaire (survol)
  // attend, React rejoue celles qui la suivent et rend un nouveau tableau à chaque rendu. Un effet qui écrit dans
  // un store à chaque nouveau tableau boucle alors sans fin et fige l'onglet.
  const selectionKey = ui.selection.map((target) => `${target.kind}:${target.id}`).join('|');
  useEffect(() => {
    if (selectionKey && editModeStore.getState().focus !== scope) editModeStore.setState({ focus: scope });
  }, [selectionKey, scope]);
  const clearSelection = useCallback(() => setUi((u) => (u.selection.length ? { ...u, selection: [] } : u)), []);
  useEffect(() => {
    if (editMode.focus !== null && editMode.focus !== scope) clearSelection();
  }, [editMode.focus, scope, clearSelection]);

  const hosts = useRef(new Map<string, HTMLElement>());
  const host = useCallback((id: string) => {
    // Une page a déjà son nœud permanent : on l'adopte tel quel.
    let node = hosts.current.get(id) ?? getPageHost(id)?.node;
    if (node) hosts.current.set(id, node);
    if (!node) {
      node = document.createElement('div');
      node.style.display = 'contents';
      hosts.current.set(id, node);
    }
    return node;
  }, []);

  const value = useMemo(
    () => ({ system, state, tree, viewport, ui, setUi, host, scope, closePanel: clearSelection }),
    [system, state, tree, viewport, ui, host, scope, clearSelection],
  );
  const editing = !!state.draft;
  const nodeUi = editing ? ui : IDLE_UI;
  const nodeValue = useMemo(
    () => ({ scope, editing, ui: nodeUi, host, elements: state.elements }),
    [scope, editing, nodeUi, host, state.elements],
  );
  return (
    <RegionsContext.Provider value={value}>
      <NodeContext.Provider value={nodeValue}>{children}</NodeContext.Provider>
      {elementSlot && <ExtensionElements slot={elementSlot} state={elementState} isAvailable={isElementAvailable} />}
      <EditorController sortChord={sortChord} newRegionPrefix={newRegionPrefix} />
      {(panel ?? editMode.panel) && <PanelHost panel={(panel ?? editMode.panel)!} />}
      {/* En dernier : mesure après que tout le contenu a pris sa nouvelle place. */}
      <LayoutMotion scope={scope} tree={tree} state={state} />
    </RegionsContext.Provider>
  );
};
