/**
 * Actionneurs (étape F3.3) : les gestes que l'agent peut faire sur la page, joués comme un humain
 * les ferait (événements réels, focus, défilement), sur des éléments obtenus par le résolveur de
 * cibles et jugés par la garde locale. Chaque geste rend un `ActionResult` ; une interruption
 * (`signal`) lève une `AbortError` et laisse la page où le geste s'est arrêté.
 */
import type { ActionResult } from '@egen-civitas/esm-agent-protocol';
import { click, focus, hover } from './click.js';
import { createContext } from './context.js';
import type { ActuatorOptions } from './context.js';
import { drag } from './drag.js';
import { pressKey } from './press-key.js';
import { scroll } from './scroll.js';
import { selectOption } from './select.js';
import { toggle } from './toggle.js';
import { typeText } from './type.js';
import { upload } from './upload.js';
import { waitFor } from './wait-for.js';
import type {
  ClickParams,
  DragParams,
  FocusParams,
  GestureOptions,
  HoverParams,
  PressKeyParams,
  ScrollParams,
  SelectOptionParams,
  ToggleParams,
  TypeParams,
  UploadParams,
  WaitForParams,
} from './types.js';

export interface Actuators {
  click(params: ClickParams, options?: GestureOptions): Promise<ActionResult>;
  hover(params: HoverParams, options?: GestureOptions): Promise<ActionResult>;
  type(params: TypeParams, options?: GestureOptions): Promise<ActionResult>;
  selectOption(params: SelectOptionParams, options?: GestureOptions): Promise<ActionResult>;
  toggle(params: ToggleParams, options?: GestureOptions): Promise<ActionResult>;
  pressKey(params: PressKeyParams, options?: GestureOptions): Promise<ActionResult>;
  scroll(params: ScrollParams, options?: GestureOptions): Promise<ActionResult>;
  drag(params: DragParams, options?: GestureOptions): Promise<ActionResult>;
  upload(params: UploadParams, options?: GestureOptions): Promise<ActionResult>;
  focus(params: FocusParams, options?: GestureOptions): Promise<ActionResult>;
  waitFor(params: WaitForParams, options?: GestureOptions): Promise<ActionResult>;
}

export function createActuators(options: ActuatorOptions): Actuators {
  const ctx = createContext(options);
  return {
    click: (params, gesture) => click(ctx, params, gesture),
    hover: (params, gesture) => hover(ctx, params, gesture),
    type: (params, gesture) => typeText(ctx, params, gesture),
    selectOption: (params, gesture) => selectOption(ctx, params, gesture),
    toggle: (params, gesture) => toggle(ctx, params, gesture),
    pressKey: (params, gesture) => pressKey(ctx, params, gesture),
    scroll: (params, gesture) => scroll(ctx, params, gesture),
    drag: (params, gesture) => drag(ctx, params, gesture),
    upload: (params, gesture) => upload(ctx, params, gesture),
    focus: (params, gesture) => focus(ctx, params, gesture),
    waitFor: (params, gesture) => waitFor(ctx, params, gesture),
  };
}

export { isEngineEvent } from './engine-events.js';
export type { ActuatorOptions } from './context.js';
export type {
  ActionGuard,
  Clock,
  FileSource,
  GestureInfo,
  GestureKind,
  GuardRefusal,
  GuardRequest,
  Presenter,
  ScreenObserver,
} from './ports.js';
export type * from './types.js';
