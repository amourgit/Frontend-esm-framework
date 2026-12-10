/** @module @category Dimensions */
import { getGlobalStore } from '@egen-civitas/esm-state';
import { type DimensionContext, EMPTY_CONTEXT } from './context.js';

export const DIMENSION_CONTEXT_STORE = 'egen-dimension-context';

/** Lecture seule pour les apps : le moteur est l'unique écrivain. */
export const getDimensionContextStore = () => getGlobalStore<DimensionContext>(DIMENSION_CONTEXT_STORE, EMPTY_CONTEXT);
