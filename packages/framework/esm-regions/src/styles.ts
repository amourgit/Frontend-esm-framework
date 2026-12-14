/** @module @category Regions */
import type { CSSProperties } from 'react';
import type { Settings } from './types.js';

/** Traduit les réglages d'un nœud en CSS. `placed` : le parent positionne librement ses enfants. */
export function toStyle(settings: Settings, placed = false): CSSProperties {
  const { layout = {}, size = {}, position = {}, appearance = {}, behavior = {} } = settings;
  const free = layout.mode === 'absolute' || layout.mode === 'free';
  const { vars, css, padding, margin, radius, shadow, ...look } = appearance;
  const style: Record<string, unknown> = {
    display: layout.mode === 'grid' ? 'grid' : free ? 'block' : 'flex',
    position: placed ? 'absolute' : 'relative',
    boxSizing: 'border-box',
    flexDirection: layout.direction,
    justifyContent: layout.justify,
    alignItems: layout.align,
    flexWrap: layout.wrap,
    gap: layout.gap,
    gridTemplateColumns: layout.columns,
    gridTemplateRows: layout.rows,
    width: size.width,
    height: size.height,
    minWidth: size.minWidth,
    minHeight: size.minHeight,
    maxWidth: size.maxWidth,
    maxHeight: size.maxHeight,
    flexGrow: size.grow,
    flexShrink: size.shrink,
    flexBasis: size.basis,
    alignSelf: position.alignSelf,
    zIndex: position.z,
    left: placed ? position.x : undefined,
    top: placed ? position.y : undefined,
    padding,
    margin,
    borderRadius: radius,
    boxShadow: shadow,
    overflow: behavior.overflow,
    ...look,
    ...vars,
  };
  // En dernier : le CSS libre l'emporte.
  for (const [property, value] of Object.entries(css ?? {})) {
    style[property.startsWith('--') ? property : property.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
  }
  if (behavior.sticky && behavior.sticky !== 'none') {
    style.position = 'sticky';
    style[behavior.sticky] = 0;
  }
  Object.keys(style).forEach((key) => style[key] === undefined && delete style[key]);
  return style as CSSProperties;
}
