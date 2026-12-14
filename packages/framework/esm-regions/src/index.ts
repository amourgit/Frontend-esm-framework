// Les noms exportés sont préfixés « region » : ils cohabitent avec le reste du framework.
export type {
  Device as RegionDevice,
  NodeKind as RegionNodeKind,
  Settings as RegionSettings,
  TreeNode as RegionTreeNode,
  LayoutSettings as RegionLayoutSettings,
  SizeSettings as RegionSizeSettings,
  PositionSettings as RegionPositionSettings,
  AppearanceSettings as RegionAppearanceSettings,
  BehaviorSettings as RegionBehaviorSettings,
  VisibilitySettings as RegionVisibilitySettings,
  RuleSettings as RegionRuleSettings,
  LifetimeSettings as RegionLifetimeSettings,
  ResponsiveSettings as RegionResponsiveSettings,
  PresentElement as RegionPresentElement,
  RegionsNode,
  RegionsDocument,
} from './types.js';
export {
  FIELDS as REGION_FIELDS,
  type FieldSpec as RegionFieldSpec,
  emptyDocument as emptyRegionsDocument,
  sanitizeDocument as sanitizeRegionsDocument,
  isSafeCss as isSafeRegionCss,
  isSafeId as isSafeRegionId,
} from './schema.js';
export {
  DEFAULT_LAYER_ORDER as DEFAULT_REGION_LAYER_ORDER,
  layerKey as regionLayerKey,
  layerKeys as regionLayerKeys,
  mergeDocuments as mergeRegionDocuments,
  type LayerContext as RegionLayerContext,
  type LayerScope as RegionLayerScope,
} from './layers.js';
export {
  resolveTree as resolveRegionTree,
  pathTo as regionPathTo,
  isVisible as isRegionVisible,
  type ResolveOptions as RegionResolveOptions,
  type ResolvedTree as ResolvedRegionTree,
} from './tree.js';
export {
  can as canEditRegion,
  type Grant as RegionGrant,
  type RegionAction,
  type RightsPolicy as RegionRightsPolicy,
} from './rights.js';
export {
  applyCommand as applyRegionCommand,
  summarizeChanges as summarizeRegionChanges,
  type Command as RegionCommand,
  type CommandError as RegionCommandError,
  type CommandResult as RegionCommandResult,
} from './commands.js';
export {
  browserPersistence as browserRegionPersistence,
  memoryPersistence as memoryRegionPersistence,
  RegionConflictError,
  type LayerRecord as RegionLayerRecord,
  type PersistencePort as RegionPersistencePort,
} from './ports.js';
export {
  createRegionSystem,
  configureRegionSystem,
  getRegionSystem,
  type RegionSystem,
  type RegionSystemOptions,
  type RegionSystemState,
  type SystemError as RegionError,
  type SystemResult as RegionResult,
  type Draft as RegionDraft,
} from './system.js';
export { toStyle as regionStyle } from './styles.js';
export {
  pickAt as pickRegionTarget,
  select as selectRegionTarget,
  navigate as navigateRegionTargets,
  insertionIndex as regionInsertionIndex,
  isChordHeld as isRegionChordHeld,
  newRegionId,
  dropCommands as regionDropCommands,
  type Drop as RegionDrop,
  type Target as RegionTarget,
  type Direction as RegionDirection,
} from './editor.js';
export { useRegions, type EditorUi as RegionEditorUi, type RegionsContextValue } from './react/context.js';
export { RegionsProvider, type RegionsProviderProps } from './react/RegionsProvider.js';
export { Region, RegionGroup } from './react/Region.js';
export { REGION_SLOT, type RegionElementMeta } from './react/elements.js';
