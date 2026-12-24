import { type ConfigSchema, Type, validators } from '@egen-civitas/esm-config';

export const defaultRedirectAuthFailureUrl = '${egenSpaBase}/login';

export const configSchema: ConfigSchema = {
  redirectAuthFailure: {
    enabled: {
      _type: Type.Boolean,
      _default: true,
      _description: 'Whether to redirect logged-out users to `redirectAuthFailure.url`',
    },
    url: {
      _type: Type.String,
      _default: defaultRedirectAuthFailureUrl,
      _validators: [validators.isUrl],
      _description:
        'The url to which users will be redirected when they are logged out. If set to blank, the `location` header from the response will be used.',
    },
    errors: {
      _type: Type.Array,
      _default: [401],
      _elements: {
        _type: Type.Number,
        _validators: [validators.inRange(100, 600)],
      },
      _description: 'The HTTP error codes for which users will be redirected',
    },
    resolvePromise: {
      _type: Type.Boolean,
      _default: false,
      _description:
        "Changes how requests that fail authentication are handled. Try messing with this if redirects to the login page aren't working correctly.",
    },
  },
  followRedirects: {
    _type: Type.Boolean,
    _default: true,
    _description: 'Whether egenFetch should support redirects returned from the backend',
  },
  csrf: {
    headerName: {
      _type: Type.String,
      _default: '',
      _description:
        'Name of the anti-CSRF header the backend requires on write requests (e.g. `X-Csrf`). Empty: nothing is sent.',
    },
  },
  sessionSync: {
    enabled: {
      _type: Type.Boolean,
      _default: true,
      _description:
        'Whether to periodically revalidate the session (`GET /session`) so guards react to expiration without waiting for a stale (> 60 s) read or a reload.',
    },
    intervalMs: {
      _type: Type.Number,
      _default: 3000,
      _validators: [validators.inRange(500, 3_600_000)],
      _description: 'Delay between two session revalidation probes, in milliseconds.',
    },
    pauseWhenHidden: {
      _type: Type.Boolean,
      _default: true,
      _description: 'Skip probes while the document is hidden; refresh immediately when it becomes visible again.',
    },
  },
};

export interface EsmApiConfigObject {
  redirectAuthFailure: {
    enabled: boolean;
    url: string;
    errors: number[];
    resolvePromise: boolean;
  };
  followRedirects: boolean;
  csrf: {
    headerName: string;
  };
  sessionSync: {
    enabled: boolean;
    intervalMs: number;
    pauseWhenHidden: boolean;
  };
}
