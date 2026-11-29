import { getConfigStore } from '@egen-civitas/esm-config';

/**
 * Sets up the branding CSS variables by applying the configured brand colors
 * to the document root.
 *
 * @internal
 */
export function setupBranding() {
  getConfigStore('@egen-civitas/esm-styleguide').subscribe((store) => {
    if (store.loaded && store.config) {
      // Vide = on laisse la valeur du thème (--brand-0N: var(--primary) dans styles.css).
      ([['--brand-01', 'Brand color #1'], ['--brand-02', 'Brand color #2'], ['--brand-03', 'Brand color #3']] as const).forEach(
        ([name, key]) => setGlobalCSSVariable(name, store.config[key]),
      );
    }
  });

  function setGlobalCSSVariable(name: string, value?: string) {
    if (value) document.documentElement.style.setProperty(name, value);
    else document.documentElement.style.removeProperty(name);
  }
}
