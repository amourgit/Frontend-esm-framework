import type {} from '@egen-civitas/esm-globals';
import { getFrameworkConfig } from '@egen-civitas/esm-runtime-config';

export function isDevEnabled() {
  return getFrameworkConfig().dev.environment === 'development' || localStorage.getItem('egen:devtools') === 'true';
}
