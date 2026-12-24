import { isObservable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getConfig } from '@egen-civitas/esm-config';
import { navigate } from '@egen-civitas/esm-navigation';
import { egenFetch, egenObservableFetch } from './egen-fetch';
import { setCsrfHeaderName } from './csrf';

vi.mock('@egen-civitas/esm-navigation', () => ({
  clearHistory: vi.fn(),
  navigate: vi.fn(),
}));

const mockGetConfig = vi.mocked(getConfig);
const mockNavigate = vi.mocked(navigate);

describe('egenFetch', () => {
  beforeEach(() => {
    mockGetConfig.mockReturnValue(
      Promise.resolve({
        redirectAuthFailure: {
          enabled: true,
          url: '${egenSpaBase}/login',
          errors: [401],
          resolvePromise: false,
        },
      }),
    );
    window.egenBase = '/egen-civitas';
    window.getEgenSpaBase = () => '/egen/';
    window.fetch = vi.fn();
    Object.defineProperty(window, 'location', {
      writable: true,
      value: { assign: vi.fn() },
    });
  });

  afterEach(() => {
    // @ts-expect-error Not normally deletable
    delete window.egenBase;
    // @ts-expect-error Not normally deletable
    delete window.getEgenSpaBase;
  });

  it('envoie l’en-tête CSRF configuré sur les écritures de même origine seulement', () => {
    // @ts-expect-error
    window.fetch.mockReturnValue(new Promise(() => {}));
    setCsrfHeaderName('X-Any-Csrf');
    egenFetch('/ws/rest/v1/session', { method: 'DELETE' });
    egenFetch('/ws/rest/v1/session');
    egenFetch('https://autre.example/api', { method: 'POST' });
    const sent = vi.mocked(window.fetch).mock.calls.map(([, init]) => (init?.headers as Record<string, string>)['X-Any-Csrf']);
    expect(sent).toEqual(['1', undefined, undefined]);
    setCsrfHeaderName('');
  });

  it(`throws an error if you don't pass in a url string`, () => {
    // @ts-expect-error
    expect(() => egenFetch()).toThrow(/first argument/);
    // @ts-expect-error
    expect(() => egenFetch({})).toThrow(/first argument/);
  });

  it('throws an error if you pass in an invalid fetchInit object', () => {
    // @ts-expect-error
    expect(() => egenFetch('/session', 'invalid second arg')).toThrow(/second argument/);

    // @ts-expect-error
    expect(() => egenFetch('/session', 123)).toThrow(/second argument/);
  });

  it('throws an Error if there is no egenBase', () => {
    // @ts-expect-error
    delete window.egenBase;

    expect(() => egenFetch('/session')).toThrow(/egenBase/);
  });

  it('calls window.fetch with the correct arguments for a basic GET request', () => {
    // @ts-expect-error
    window.fetch.mockReturnValue(new Promise(() => {}));
    egenFetch('/ws/rest/v1/session');
    expect(window.fetch).toHaveBeenCalledWith('/egen-civitas/ws/rest/v1/session', {
      headers: {
        Accept: 'application/json',
        'Disable-WWW-Authenticate': 'true',
      },
    });
  });

  it('calls window.fetch correctly for requests that have a request body', () => {
    // @ts-expect-error
    window.fetch.mockReturnValue(new Promise(() => {}));
    const requestBody = { some: 'json' };
    egenFetch('/ws/rest/v1/session', {
      method: 'POST',
      body: requestBody,
    });
    expect(window.fetch).toHaveBeenCalledWith('/egen-civitas/ws/rest/v1/session', {
      headers: {
        Accept: 'application/json',
        'Disable-WWW-Authenticate': 'true',
      },
      body: JSON.stringify(requestBody),
      method: 'POST',
    });
  });

  it('allows you to specify your own Accept request header', () => {
    // @ts-expect-error mockReturnValue only exists on the mock, not on the raw type
    window.fetch.mockReturnValue(new Promise(() => {}));
    egenFetch('/ws/rest/v1/session', {
      headers: {
        Accept: 'application/xml',
      },
    });
    expect(window.fetch).toHaveBeenCalledWith('/egen-civitas/ws/rest/v1/session', {
      headers: {
        Accept: 'application/xml',
        'Disable-WWW-Authenticate': 'true',
      },
    });
  });

  it('allows you to specify no Accept request header to be sent', () => {
    // @ts-expect-error
    window.fetch.mockReturnValue(new Promise(() => {}));
    egenFetch('/ws/rest/v1/session', {
      headers: {
        // specifically null on purpose
        Accept: null,
      },
    });

    expect(window.fetch).toHaveBeenCalledWith('/egen-civitas/ws/rest/v1/session', {
      headers: {
        'Disable-WWW-Authenticate': 'true',
      },
    });
  });

  it('returns a promise that resolves with a json object when the request succeeds', async () => {
    // @ts-expect-error
    window.fetch.mockReturnValue(
      Promise.resolve({
        ok: true,
        status: 200,
        clone: () => ({
          text: () => Promise.resolve('{ "value": "hi" }'),
        }),
      }),
    );

    const response = await egenFetch('/ws/rest/v1/session');
    expect(response.status).toBe(200);
    expect(response.data).toEqual({ value: 'hi' });
  });

  it('returns a promise that resolves with null when the request succeeds with HTTP 204', async () => {
    // @ts-expect-error
    window.fetch.mockReturnValue(
      Promise.resolve({
        ok: true,
        status: 204,
        json: () => Promise.reject(Error("No json for HTTP 204's!!")),
      }),
    );

    const response = await egenFetch('/ws/rest/v1/session');
    expect(response.status).toBe(204);
    expect(response.data).toEqual(null);
  });

  it('gives you an amazing error when the server responds with a 500 that has json', async () => {
    // @ts-expect-error
    window.fetch.mockReturnValue(
      Promise.resolve({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        clone: () => ({
          text: () =>
            Promise.resolve(
              JSON.stringify({
                error: 'The server is dead',
              }),
            ),
        }),
      }),
    );

    try {
      await egenFetch('/ws/rest/v1/session');
      fail("Promise shouldn't resolve when server responds with 500");
    } catch (err) {
      expect(err.message).toMatch(/Server responded with 500 \(Internal Server Error\)/);
      expect(err.message).toMatch(/\/ws\/rest\/v1\/session/);
      expect(err.responseBody).toEqual({ error: 'The server is dead' });
      expect(err.response.status).toBe(500);
    }
  });

  it("gives you an amazing error when the server responds with a 400 that doesn't have json", async () => {
    // @ts-expect-error
    window.fetch.mockReturnValue(
      Promise.resolve({
        ok: false,
        status: 400,
        statusText: 'You goofed up',
        clone: () => ({
          text: () => Promise.resolve('a string response body'),
        }),
      }),
    );

    try {
      await egenFetch('/ws/rest/v1/session');
      fail("Promise shouldn't resolve when server responds with 400");
    } catch (err) {
      expect(err.message).toMatch(/Server responded with 400 \(You goofed up\)/);
      expect(err.message).toMatch(/\/ws\/rest\/v1\/session/);
      expect(err.responseBody).toEqual('a string response body');
      expect(err.response.status).toBe(400);
    }
  });

  describe('EgenFetchError.problem (RFC 9457)', () => {
    it('is populated when the server responds with a Problem Details body', async () => {
      // @ts-expect-error
      window.fetch.mockReturnValue(
        Promise.resolve({
          ok: false,
          status: 403,
          statusText: 'Forbidden',
          clone: () => ({
            text: () =>
              Promise.resolve(
                JSON.stringify({
                  type: 'https://example.com/probs/out-of-credit',
                  title: 'You do not have enough credit.',
                  status: 403,
                  detail: 'Your current balance is 30, but that costs 50.',
                  instance: '/account/12345/msgs/abc',
                }),
              ),
          }),
        }),
      );

      try {
        await egenFetch('/ws/rest/v1/concept');
        fail("Promise shouldn't resolve when server responds with 403");
      } catch (err) {
        expect(err.problem).toEqual({
          type: 'https://example.com/probs/out-of-credit',
          title: 'You do not have enough credit.',
          status: 403,
          detail: 'Your current balance is 30, but that costs 50.',
          instance: '/account/12345/msgs/abc',
        });
        // Purely additive: responseBody keeps working exactly as before.
        expect(err.responseBody).toEqual({
          type: 'https://example.com/probs/out-of-credit',
          title: 'You do not have enough credit.',
          status: 403,
          detail: 'Your current balance is 30, but that costs 50.',
          instance: '/account/12345/msgs/abc',
        });
      }
    });

    it("defaults problem.type to 'about:blank' when the server omits it", async () => {
      // @ts-expect-error
      window.fetch.mockReturnValue(
        Promise.resolve({
          ok: false,
          status: 404,
          statusText: 'Not Found',
          clone: () => ({
            text: () => Promise.resolve(JSON.stringify({ title: 'Resource not found' })),
          }),
        }),
      );

      try {
        await egenFetch('/ws/rest/v1/session');
        fail("Promise shouldn't resolve when server responds with 404");
      } catch (err) {
        expect(err.problem).toEqual({ type: 'about:blank', title: 'Resource not found' });
      }
    });

    it('is undefined when the response body is a JSON object without a title', async () => {
      // @ts-expect-error
      window.fetch.mockReturnValue(
        Promise.resolve({
          ok: false,
          status: 500,
          statusText: 'Internal Server Error',
          clone: () => ({
            text: () => Promise.resolve(JSON.stringify({ error: 'The server is dead' })),
          }),
        }),
      );

      try {
        await egenFetch('/ws/rest/v1/session');
        fail("Promise shouldn't resolve when server responds with 500");
      } catch (err) {
        expect(err.problem).toBeUndefined();
        // responseBody is still there, untouched, for callers that don't use RFC 9457.
        expect(err.responseBody).toEqual({ error: 'The server is dead' });
      }
    });

    it('is undefined when the response body is a plain string, not JSON', async () => {
      // @ts-expect-error
      window.fetch.mockReturnValue(
        Promise.resolve({
          ok: false,
          status: 400,
          statusText: 'You goofed up',
          clone: () => ({
            text: () => Promise.resolve('a string response body'),
          }),
        }),
      );

      try {
        await egenFetch('/ws/rest/v1/session');
        fail("Promise shouldn't resolve when server responds with 400");
      } catch (err) {
        expect(err.problem).toBeUndefined();
      }
    });

    it('is undefined when the server sends no body at all', async () => {
      // @ts-expect-error
      window.fetch.mockReturnValue(
        Promise.resolve({
          ok: false,
          status: 502,
          statusText: 'Bad Gateway',
          clone: () => ({
            text: () => Promise.reject(new Error('no body')),
          }),
        }),
      );

      try {
        await egenFetch('/ws/rest/v1/session');
        fail("Promise shouldn't resolve when server responds with 502");
      } catch (err) {
        expect(err.problem).toBeUndefined();
        expect(err.responseBody).toBeNull();
      }
    });
  });

  it('redirects to the Location header URL when a 401 response contains a Location header (auth-module challenge)', async () => {
    mockGetConfig.mockResolvedValueOnce({
      redirectAuthFailure: {
        enabled: true,
        url: '',
        errors: [401],
        resolvePromise: true,
      },
    });

    // @ts-expect-error
    window.fetch.mockReturnValue(
      Promise.resolve({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        headers: {
          has: (name: string) => name.toLowerCase() === 'location',
          get: (name: string) => (name.toLowerCase() === 'location' ? '/module/authentication/login.form' : null),
        },
        text: () => Promise.resolve(''),
      }),
    );

    await egenFetch('/ws/rest/v1/session');

    expect(mockNavigate.mock.calls[0][0]).toStrictEqual({
      to: '/module/authentication/login.form',
    });
  });

  it('redirects to the default login URL when a 401 response has no Location header (genuine auth failure)', async () => {
    mockGetConfig.mockResolvedValueOnce({
      redirectAuthFailure: {
        enabled: true,
        url: '',
        errors: [401],
        resolvePromise: true,
      },
    });

    // @ts-expect-error
    window.fetch.mockReturnValue(
      Promise.resolve({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        headers: {
          has: (name: string) => false,
          get: (name: string) => null,
        },
        text: () => Promise.resolve(''),
      }),
    );

    await egenFetch('/ws/rest/v1/session');

    expect(mockNavigate.mock.calls[0][0]).toStrictEqual({
      to: '${egenSpaBase}/login',
    });
  });

  it('navigates to spa login page when the server responds with a 401', async () => {
    mockGetConfig.mockResolvedValueOnce({
      redirectAuthFailure: {
        enabled: true,
        url: '/egen/login',
        errors: [401],
        resolvePromise: true,
      },
    });

    // @ts-expect-error
    window.fetch.mockReturnValue(
      Promise.resolve({
        ok: false,
        status: 401,
        statusText: 'You are not authorized',
        text: () => Promise.resolve('a string response body'),
      }),
    );

    await egenFetch('/ws/rest/v1/session');

    expect(mockNavigate.mock.calls[0][0]).toStrictEqual({
      to: '/egen/login',
    });
  });
});

describe('egenObservableFetch', () => {
  beforeEach(() => {
    window.egenBase = '/egen-civitas';
    window.fetch = vi.fn();
  });

  it('calls window.fetch with the correct arguments for a basic GET request', async () => {
    // @ts-ignore
    window.fetch.mockReturnValue(
      Promise.resolve({
        ok: true,
        status: 200,
        clone: () => ({
          text: () => Promise.resolve('{"value": "hi"}'),
        }),
      }),
    );

    const observable = egenObservableFetch('/ws/rest/v1/session');
    expect(isObservable(observable)).toBe(true);

    await new Promise<void>((resolve, reject) =>
      observable.subscribe(
        (response) => {
          expect(response.data).toEqual({ value: 'hi' });
          resolve();
        },
        (err) => {
          reject(err);
        },
      ),
    );

    expect(window.fetch).toHaveBeenCalled();
    // @ts-expect-error
    expect(window.fetch.mock.calls[0][0]).toEqual('/egen-civitas/ws/rest/v1/session');
    // @ts-expect-error
    expect(window.fetch.mock.calls[0][1].headers.Accept).toEqual('application/json');
  });

  it('aborts the fetch request when subscription is unsubscribed', () => {
    // @ts-expect-error
    window.fetch.mockReturnValue(new Promise(() => {}));

    const subscription = egenObservableFetch('/ws/rest/v1/session').subscribe();
    // @ts-expect-error
    const abortSignal: AbortSignal = window.fetch.mock.calls[0][1].signal;
    expect(abortSignal.aborted).toBe(false);

    subscription.unsubscribe();
    expect(abortSignal.aborted).toBe(true);
  });
});
