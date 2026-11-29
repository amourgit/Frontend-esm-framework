import { getConfigStore } from '@egen-civitas/esm-config';

/**
 * Sets up the branding CSS variables by applying the configured brand colors
 * to the document root. Une valeur vide laisse la couleur du thème
 * (`--brand-0N: var(--primary)` dans styles.css).
 *
 * @internal
 */
export function setupBranding() {
  getConfigStore('@egen-civitas/esm-styleguide').subscribe((store) => {
    const config = store.config;
    if (store.loaded && config) {
      setGlobalCSSVariable('--brand-01', config['Brand color #1']);
      setGlobalCSSVariable('--brand-02', config['Brand color #2']);
      setGlobalCSSVariable('--brand-03', config['Brand color #3']);
    }
  });

  function setGlobalCSSVariable(name: string, value?: string) {
    if (value) {
      document.documentElement.style.setProperty(name, value);
    } else {
      document.documentElement.style.removeProperty(name);
    }
  }
}
