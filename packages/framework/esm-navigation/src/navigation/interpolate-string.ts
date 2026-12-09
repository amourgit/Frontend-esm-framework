import { getFrameworkConfig } from '@egen-civitas/esm-runtime-config';
/** @module @category Navigation */

function trimTrailingSlash(str: string) {
  return str.replace(/\/$/, '');
}

/**
 * Interpolates a string with egenBase and egenSpaBase.
 *
 * Useful for accepting `${egenBase}` or `${egenSpaBase}`plus additional template
 * parameters in configurable URLs.
 *
 * Example usage:
 * ```js
 * interpolateUrl("test ${egenBase} ${egenSpaBase} ok");
 *    // will return "test /egen /egen ok"
 *
 * interpolateUrl("${egenSpaBase}/entity/${entityUuid}", {
 *    entityUuid: "4fcb7185-c6c9-450f-8828-ccae9436bd82",
 * }); // will return "/egen/entity/4fcb7185-c6c9-450f-8828-ccae9436bd82"
 * ```
 *
 * This can be used in conjunction with the `navigate` function like so
 * ```js
 * navigate({
 *  to: interpolateUrl(
 *    "${egenSpaBase}/entity/${entityUuid}",
 *    { entityUuid: entity.uuid }
 *  )
 * }); // will navigate to "/egen/entity/4fcb7185-c6c9-450f-8828-ccae9436bd82"
 * ```
 *
 * @param template A string to interpolate
 * @param additionalParams Additional values to interpolate into the string template
 * @returns The interpolated string with all template parameters replaced.
 */
export function interpolateUrl(template: string, additionalParams?: { [key: string]: string }): string {
  const egenSpaBase = trimTrailingSlash(window.getEgenSpaBase());
  return interpolateString(template, {
    // base absente : `undefined` (et non `null`), car `Array.join(undefined)` et `join(null)` diffèrent
    egenBase: (getFrameworkConfig().paths.apiBase ?? undefined) as string,
    egenSpaBase: egenSpaBase,
    ...additionalParams,
  }).replace(/^\/\//, '/'); // remove extra initial slash if present
}

/**
 * Interpolates values of `params` into the `template` string.
 *
 * Example usage:
 * ```js
 * interpolateString("test ${one} ${two} 3", {
 *    one: "1",
 *    two: "2",
 * }); // will return "test 1 2 3"
 * interpolateString("test ok", { one: "1", two: "2" }) // will return "test ok"
 * ```
 *
 * @param template With optional params wrapped in `${ }`
 * @param params Values to interpolate into the string template
 * @returns The template string with all parameter placeholders replaced by their values.
 */
export function interpolateString(template: string, params: { [key: string]: string }): string {
  const names = Object.keys(params);
  return names.reduce((prev, curr) => prev.split('${' + curr + '}').join(params[curr]), template);
}
