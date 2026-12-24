/** @module @category Navigation */
import { navigateToUrl } from 'single-spa';
import { interpolateUrl } from './interpolate-string.js';
import { isNativeTarget } from '@egen-civitas/esm-globals';
import { getPlatform } from '@egen-civitas/esm-platform';

function trimTrailingSlash(str: string) {
  return str.replace(/\/$/, '');
}

export type TemplateParams = { [key: string]: string };

export interface NavigateOptions {
  to: string;
  templateParams?: TemplateParams;
}

/**
 * Calls `location.assign` for non-SPA paths and [navigateToUrl](https://single-spa.js.org/docs/api/#navigatetourl) for SPA paths
 *
 * #### Example usage:
 * ```js
 * @example
 * const config = useConfig();
 * const submitHandler = () => {
 *   navigate({ to: config.links.submitSuccess });
 * };
 * ```
 *
 * #### Example behavior::
 * ```js
 * @example
 * navigate({ to: "/some/path" }); // => window.location.assign("/some/path")
 * navigate({ to: "https://single-spa.js.org/" }); // => window.location.assign("https://single-spa.js.org/")
 * navigate({ to: "${egenBase}/some/path" }); // => window.location.assign("/api/some/path")
 * navigate({ to: "/egen/foo/page" }); // => navigateToUrl("/egen/foo/page")
 * navigate({ to: "${egenSpaBase}/bar/page" }); // => navigateToUrl("/egen/bar/page")
 * navigate({ to: "/${egenSpaBase}/baz/page" }) // => navigateToUrl("/egen/baz/page")
 * navigate({ to: "https://egen.alpha.vercel.com/${egenSpaBase}/qux/page" }); // => navigateToUrl("/egen/qux/page")
 *   if `window.location.origin` == "https://egen.alpha.vercel.com", else will use window.location.assign
 * ```
 *
 * @param to The target path or URL. Supports templating with 'egenBase', 'egenSpaBase',
 * and any additional template parameters defined in `templateParams`.
 * For example, `${egenSpaBase}/home` will resolve to `/egen/home`
 * for implementations using the standard Egen and SPA base paths.
 * If `templateParams` contains `{ foo: "bar" }`, then the URL `${egenBase}/${foo}`
 * will become `/api/bar`.
 */
export function navigate({ to, templateParams }: NavigateOptions): void {
  const egenSpaBase = trimTrailingSlash(window.getEgenSpaBase());
  const target = interpolateUrl(to, templateParams).replace(window.location.origin, '');
  // À la frontière d'un segment : avec une base `/egen`, `/egen-api/...` n'est PAS une page de l'application.
  const isSpaPath =
    egenSpaBase === '' ||
    target === egenSpaBase ||
    ['/', '?', '#'].some((separator) => target.startsWith(egenSpaBase + separator));

  if (isSpaPath) {
    navigateToUrl(target);
  } else if (isNativeTarget() && /^[a-z][a-z0-9+.-]*:/i.test(target)) {
    // Natif : `location.assign` vers une URL absolue REMPLACERAIT le SPA dans le WebView (l'app disparaît et du code
    // distant non revu s'y exécuterait). La sortie passe par le Host, qui n'autorise que https:, mailto: et tel: ;
    // tout autre schéma (javascript:, data:, file:…) est refusé et journalisé.
    getPlatform()
      .openExternal.open(target)
      .catch((error: unknown) =>
        console.error(`[egen-navigation] Navigation externe refusée vers "${target}" :`, error),
      );
  } else {
    window.location.assign(target);
  }
}
