/** @module @category API */
import { Observable } from 'rxjs';
import { getFrameworkConfig, getService } from '@egen-civitas/esm-runtime-config';
import { isPlainObject } from 'lodash-es';
import { getConfig } from '@egen-civitas/esm-config';
import { clearHistory, navigate } from '@egen-civitas/esm-navigation';
import type { FetchResponse } from './types/index.js';
import { defaultRedirectAuthFailureUrl, type EsmApiConfigObject } from './config-schema.js';
import { isProblemDetails, type ProblemDetails } from './problem-details.js';
import { getAuthorizationProvider, refreshAuthorization } from './authorization.js';
import { httpTransportService } from './http-transport.js';
import { getCsrfHeaders } from './csrf.js';

/** The base URL for the Egen REST API (e.g., '/ws/rest/v1'). */
export const restBaseUrl = '/ws/rest/v1';
/** The endpoint for session management operations. */
export const sessionEndpoint = `${restBaseUrl}/session`;

/**
 * Append `path` to the Egen SPA base.
 *
 * @param path The path to append to the Egen base URL.
 * @returns The full URL with the Egen base prepended. If the path is already
 *   an absolute URL (starting with 'http'), it is returned unchanged.
 *
 * @example
 *
 * ```ts
 * makeUrl('/foo/bar');
 * // => '/egen-civitas/foo/bar'
 * ```
 */
export function makeUrl(path: string) {
  if (path && path.startsWith('http')) {
    return path;
  } else if (path[0] !== '/') {
    // ensure path starts with /
    path = '/' + path;
  }

  return `${getFrameworkConfig().paths.apiBase ?? undefined}${path}`; // base absente : « undefined », comme avant
}

/**
 * The egenFetch function is a wrapper around the
 * [browser's built-in fetch function](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch),
 * with extra handling for Egen-specific API behaviors, such as
 * request headers, authentication, authorization, and the API urls.
 *
 * @param path A string url to make the request to. Note that the
 *   egen base url (by default `/egen`) will be automatically
 *   prepended to the URL, so there is no need to include it.
 * @param fetchInit A [fetch init object](https://developer.mozilla.org/en-US/docs/Web/API/WindowOrWorkerGlobalScope/fetch#Syntax).
 *   Note that the `body` property does not need to be `JSON.stringify()`ed
 *   because egenFetch will do that for you.
 * @returns A [Promise](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise)
 *   that resolves with a [Response object](https://developer.mozilla.org/en-US/docs/Web/API/Response).
 *   Note that the egen version of the Response object has already
 *   downloaded the HTTP response body as json, and has an additional
 *   `data` property with the HTTP response json as a javascript object.
 *
 * @example
 * ```js
 * import { egenFetch } from '@egen-civitas/esm-api'
 * const abortController = new AbortController();
 * egenFetch(`${restBaseUrl}/session', {signal: abortController.signal})
 *   .then(response => {
 *     console.log(response.data.authenticated)
 *   })
 *   .catch(err => {
 *     console.error(err.status);
 *   })
 * abortController.abort();
 * egenFetch(`${restBaseUrl}/session', {
 *   method: 'POST',
 *   body: {
 *     username: 'hi',
 *     password: 'there',
 *   }
 * })
 * ```
 *
 * #### Cancellation
 *
 * To cancel a network request, use an
 * [AbortController](https://developer.mozilla.org/en-US/docs/Web/API/AbortController/abort).
 * It is best practice to cancel your network requests when the user
 * navigates away from a page while the request is pending request, to
 * free up memory and network resources and to prevent race conditions.
 *
 * @category API
 */
export function egenFetch<T = any>(path: string, fetchInit: FetchConfig = {}): Promise<FetchResponse<T>> {
  if (typeof path !== 'string') {
    throw Error("The first argument to @egen-civitas/api's egenFetch function must be a url string");
  }

  if (typeof fetchInit !== 'object') {
    throw Error("The second argument to @egen-civitas/api's egenFetch function must be a plain object.");
  }

  if (!getFrameworkConfig().paths.apiBase) {
    throw Error(
      "@egen-civitas/api is running in a browser that doesn't have window.egenBase, which is provided by egen-module-spa's HTML file.",
    );
  }

  // Prefix the url with the egen spa base
  let url: string = makeUrl(path);

  // We're going to need some headers
  if (!fetchInit.headers) {
    fetchInit.headers = {};
  }

  /* Automatically stringify javascript objects being sent in the
   * request body.
   */
  if (isPlainObject(fetchInit.body)) {
    fetchInit.body = JSON.stringify(fetchInit.body);
  }

  /* Add a request header to tell the server to respond with json,
   * since frontend code almost always wants json and the Egen
   * server won't give you json unless you explicitly ask for it.
   * If a different Accept header is preferred, pass it into the fetchInit.
   * If no Accept header is desired, pass it in explicitly as null.
   */
  if (typeof fetchInit.headers.Accept === 'undefined') {
    fetchInit.headers.Accept = 'application/json';
  }

  if (fetchInit.headers.Accept === null) {
    delete fetchInit.headers.Accept;
  }

  /* This tells the Egen REST API not to return a WWW-Authenticate
   * header. Returning that header is useful when using the API, but
   * not from a UI.
   */
  if (path.startsWith(restBaseUrl) && typeof fetchInit.headers['Disable-WWW-Authenticate'] === 'undefined') {
    fetchInit.headers['Disable-WWW-Authenticate'] = 'true';
  }

  /* Jamais vers une autre origine ; un en-tête déjà posé par l'appelant est conservé. */
  if (!/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(path)) {
    for (const [name, value] of Object.entries(getCsrfHeaders(fetchInit.method ?? 'GET'))) {
      fetchInit.headers[name] ??= value;
    }
  }

  /* We capture the stacktrace before making the request, so that if an error occurs we can
   * log a full stacktrace that includes the code that made the request and handled the response
   * Otherwise, we could run into situations where the stacktrace doesn't even show which code
   * called @egen-civitas/api.
   */
  const requestStacktrace = Error();

  /* Autorisation fournie par la plateforme (cibles natives uniquement). Sans fournisseur, rien ne change :
   * le Web continue de s'appuyer sur le cookie de session et fetch est appelé de façon synchrone.
   */
  const authorizationProvider = getAuthorizationProvider();
  const callerSetAuthorization = Object.keys(fetchInit.headers).some((key) => key.toLowerCase() === 'authorization');

  if (authorizationProvider?.credentials && typeof fetchInit.credentials === 'undefined') {
    fetchInit.credentials = authorizationProvider.credentials;
  }

  if (authorizationProvider && !callerSetAuthorization) {
    return authorizationProvider.getAuthorization().then((authorization) => {
      if (authorization) {
        (fetchInit.headers as FetchHeaders).Authorization = authorization;
      }
      return sendRequest<T>(url, fetchInit, requestStacktrace, {
        authorizationInjected: !!authorization,
        isRetry: false,
      });
    });
  }

  return sendRequest<T>(url, fetchInit, requestStacktrace, { authorizationInjected: false, isRetry: false });
}

interface SendContext {
  /** `true` si l'en-tête Authorization a été posé par egenFetch (et non par l'appelant). */
  authorizationInjected: boolean;
  /** `true` pour le rejeu unique effectué après un rafraîchissement d'autorisation. */
  isRetry: boolean;
}

function sendRequest<T>(
  url: string,
  fetchInit: FetchConfig,
  requestStacktrace: Error,
  context: SendContext,
): Promise<FetchResponse<T>> {
  return getService(httpTransportService)
    .fetch(url, fetchInit as RequestInit)
    .then(async (r) => {
      const response = r as FetchResponse<T>;

      /* HTTP 401 avec un jeton que NOUS avons injecté : on tente UN rafraîchissement (partagé entre les requêtes
       * simultanées) puis on rejoue UNE fois. Sinon (ou en cas d'échec) le traitement habituel ci-dessous s'applique.
       * Seules les requêtes idempotentes (GET/HEAD) sont rejouées, sauf `replayOnUnauthorized: true`.
       */
      const authorizationProvider = getAuthorizationProvider();
      if (
        response.status === 401 &&
        context.authorizationInjected &&
        !context.isRetry &&
        authorizationProvider?.refresh &&
        isReplayable(fetchInit) &&
        (await refreshAuthorization())
      ) {
        const refreshedAuthorization = await authorizationProvider.getAuthorization();
        if (refreshedAuthorization) {
          (fetchInit.headers as FetchHeaders).Authorization = refreshedAuthorization;
          return sendRequest<T>(url, fetchInit, requestStacktrace, { authorizationInjected: true, isRetry: true });
        }
      }

      const { redirectAuthFailure, followRedirects } = await getConfig<EsmApiConfigObject>('@egen-civitas/esm-api');
      if (response.ok) {
        if (response.status === 204) {
          if (followRedirects && response.headers.has('location')) {
            const location = response.headers.get('location');
            if (location) {
              navigate({ to: location });
            }
          }

          /* HTTP 204 - No Content
           * We should not try to download the empty response as json. Instead,
           * we return null since there is no response body.
           */
          response.data = null as unknown as T;
          return response;
        } else {
          // HTTP 200s - The request succeeded
          return response
            .clone()
            .text()
            .then((responseText) => {
              try {
                if (responseText) {
                  response.data = JSON.parse(responseText);
                }
              } catch (err) {
                // Server didn't respond with json
              }
              return response;
            });
        }
      } else {
        /* HTTP response status is not in 200s. Usually this will mean
         * either HTTP 400s (bad request from browser) or HTTP 500s (server error)
         * Our goal is to come up with best possible stacktrace and error message
         * to help developers understand the problem and debug
         */

        /*
         * Redirect to given url when redirect on auth failure is enabled
         */
        if (
          (url === makeUrl(sessionEndpoint) && response.status === 403) ||
          (redirectAuthFailure.enabled && redirectAuthFailure.errors.includes(response.status))
        ) {
          clearHistory();
          // by default, redirect to the url specified in the config.
          // If blank, use the location header from the response.
          // If that is also blank, use the default redirect url.
          const location = redirectAuthFailure.url || response.headers.get('location') || defaultRedirectAuthFailureUrl;
          navigate({ to: location });

          /* We sometimes don't really want this promise to resolve since there's no response data,
           * nor do we want it to reject because that would trigger error handling. We instead
           * want it to remain in pending status while the navigation occurs.
           */
          return redirectAuthFailure.resolvePromise
            ? (Promise.resolve() as unknown as Promise<FetchResponse>)
            : new Promise<FetchResponse>(() => {});
        } else {
          // Attempt to download a response body, if it has one
          return response
            .clone()
            .text()
            .then(
              (responseText) => {
                let responseBody = responseText;
                try {
                  responseBody = JSON.parse(responseText);
                } catch (err) {
                  // Server didn't respond with json, so just go with the response text string
                }

                /* Make the fetch promise go into "rejected" status, with the best
                 * possible stacktrace and error message.
                 */
                throw new EgenFetchError(url, response, responseBody, requestStacktrace);
              },
              (err) => {
                /* We weren't able to download a response body for this error.
                 * Time to just give the best possible stacktrace and error message.
                 */
                throw new EgenFetchError(url, response, null, requestStacktrace);
              },
            );
        }
      }
    });
}

/** Une requête peut être rejouée après un 401 si elle est idempotente, ou si l'appelant l'autorise explicitement. */
function isReplayable(fetchInit: FetchConfig): boolean {
  if (fetchInit.signal?.aborted) {
    return false;
  }
  if (typeof ReadableStream !== 'undefined' && fetchInit.body instanceof ReadableStream) {
    return false;
  }
  const method = (fetchInit.method || 'GET').toUpperCase();
  return method === 'GET' || method === 'HEAD' || fetchInit.replayOnUnauthorized === true;
}

/**
 * The egenObservableFetch function is a wrapper around egenFetch
 * that returns an [Observable](https://rxjs-dev.firebaseapp.com/guide/observable)
 * instead of a promise. It exists in case using an Observable is
 * preferred or more convenient than a promise.
 *
 * @param url See [[egenFetch]]
 * @param fetchInit See [[egenFetch]]
 * @returns An Observable that produces exactly one Response object.
 * The response object is exactly the same as for [[egenFetch]].
 *
 * @example
 *
 * ```js
 * import { egenObservableFetch } from '@egen-civitas/esm-api'
 * const subscription = egenObservableFetch(`${restBaseUrl}/session').subscribe(
 *   response => console.log(response.data),
 *   err => {throw err},
 *   () => console.log('finished')
 * )
 * subscription.unsubscribe()
 * ```
 *
 * #### Cancellation
 *
 * To cancel the network request, simply call `subscription.unsubscribe();`
 *
 * @category API
 */
export function egenObservableFetch<T>(url: string, fetchInit: FetchConfig = {}) {
  if (typeof fetchInit !== 'object') {
    throw Error('The second argument to egenObservableFetch must be either omitted or an object');
  }

  const abortController = new AbortController();

  fetchInit.signal = abortController.signal;

  return new Observable<FetchResponse<T>>((observer) => {
    let hasResponse = false;

    egenFetch(url, fetchInit).then(
      (response) => {
        hasResponse = true;
        observer.next(response);
        observer.complete();
      },
      (err) => {
        hasResponse = true;
        observer.error(err);
      },
    );

    return () => {
      if (!hasResponse) {
        abortController.abort();
      }
    };
  });
}

export class EgenFetchError extends Error implements FetchError {
  constructor(url: string, response: Response, responseBody: ResponseBody | null, requestStacktrace: Error) {
    super();
    this.message = `Server responded with ${response.status} (${response.statusText}) for url ${url}. Check err.responseBody or network tab in dev tools for more info`;
    requestStacktrace.message = this.message;
    this.responseBody = responseBody;
    this.response = response;
    // RFC 9457 (Problem Details) support: when the server sends a structured
    // error body, expose it as `problem` in addition to the raw
    // `responseBody`, so callers that understand the standard can branch on
    // `err.problem.type`/`title`/`detail` instead of parsing `responseBody`
    // themselves. `responseBody` is untouched either way — this is purely
    // additive. See ./problem-details.ts for the exact detection rule.
    this.problem = isProblemDetails(responseBody) ? { type: 'about:blank', ...responseBody } : undefined;
    this.stack = `Stacktrace for outgoing request:\n${requestStacktrace.stack}\nStacktrace for incoming response:\n${this.stack}`;
  }
  response: Response;
  responseBody: string | FetchResponseJson | null;
  /**
   * The response body, structured as an RFC 9457 Problem Details object, if
   * (and only if) the server sent one — see {@link isProblemDetails} for the
   * exact detection rule. `undefined` otherwise; always check this before
   * relying on its shape.
   */
  problem?: ProblemDetails;
}

export interface FetchConfig extends Omit<RequestInit, 'body' | 'headers'> {
  headers?: FetchHeaders;
  body?: FetchBody | string;
  /**
   * Cibles natives (fournisseur d'autorisation posé) : autorise à rejouer UNE fois une requête NON idempotente
   * (POST, PUT, PATCH, DELETE) après un 401 suivi d'un rafraîchissement réussi. Défaut : `false`.
   */
  replayOnUnauthorized?: boolean;
}

type ResponseBody = string | FetchResponseJson;

export interface FetchHeaders {
  [key: string]: string | null;
}

interface FetchBody {
  [key: string]: any;
}

export interface FetchResponseJson {
  [key: string]: any;
}

export interface FetchError {
  response: Response;
  responseBody: ResponseBody | null;
  problem?: ProblemDetails;
}
