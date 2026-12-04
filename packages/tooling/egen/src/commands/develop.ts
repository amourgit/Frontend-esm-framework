import { createRequire } from 'node:module';
import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { basename, resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolvePublicEnv } from '@egen-civitas/rspack-config';
import {
  type ImportmapDeclaration,
  type RoutesDeclaration,
  logInfo,
  logWarn,
  removeTrailingSlash,
  resolveBrandDir,
} from '../utils';

/**
 * Variables qui doivent atteindre @egen-civitas/esm-app-shell au RUNTIME
 * plutôt qu'au build. Nécessaire uniquement parce que ce paquet est
 * PRÉ-COMPILÉ (voir le commentaire détaillé plus bas, à l'endroit où cette
 * liste est consommée) : `egen develop` ne le reconstruit jamais, donc rien
 * de fixé par rspack DefinePlugin au moment du build du framework ne peut
 * plus être changé par le .env du consommateur — seule une valeur posée sur
 * `window` APRÈS coup, au moment où la page est servie, le peut encore.
 *
 * `windowKey` suit la même convention que window.egenTenantMode
 * (voir esm-globals/src/types.ts) — les tables EGEN_TENANT_* et EGEN_CTX_*
 * ci-dessous sont recopiées à l'identique depuis EGEN_TENANT_ENV_TO_WINDOW_KEY et EGEN_CTX_ENV_TO_WINDOW_KEY
 * dans esm-app-shell/rspack.config.js (même mapping, deux moments différents
 * : build du framework là-bas, service par `egen develop` ici).
 *
 * `envKey` doit rester dans une convention reconnue par PUBLIC_ENV_PREFIXES
 * (@egen-civitas/rspack-config) pour que build-time et runtime restent
 * cohérents sur ce qui est considéré "public".
 *
 * `type: 'boolean'` convertit la chaîne lue en vrai booléen JS (nécessaire
 * quand le code consommateur fait un `=== true` strict, ex.
 * isDevAuthBypassEnabled()) ; `type: 'string'` transmet la valeur telle
 * quelle (convention déjà utilisée par esm-tenant, où le parsing — booléen
 * ou autre — se fait côté esm-tenant/src/config/env.ts, pas à l'injection).
 *
 * Pour ajouter une nouvelle variable qui a besoin de ce pont : une ligne
 * ici suffit, jamais besoin de toucher au reste du pipeline.
 */
const RUNTIME_BRIDGED_VARS: ReadonlyArray<{ envKey: string; windowKey: string; type: 'boolean' | 'string' }> = [
  { envKey: 'EGEN_DEV_NO_AUTH', windowKey: 'egenDevNoAuth', type: 'boolean' },
  { envKey: 'EGEN_TENANT_MODE', windowKey: 'egenTenantMode', type: 'string' },
  { envKey: 'EGEN_TENANT_ID', windowKey: 'egenTenantId', type: 'string' },
  { envKey: 'EGEN_TENANT_PERSIST', windowKey: 'egenTenantPersist', type: 'string' },
  { envKey: 'EGEN_TENANT_RESOLUTION_ORDER', windowKey: 'egenTenantResolutionOrder', type: 'string' },
  { envKey: 'EGEN_TENANT_PATH_PREFIX', windowKey: 'egenTenantPathPrefix', type: 'string' },
  { envKey: 'EGEN_TENANT_JWT_CLAIM', windowKey: 'egenTenantJwtClaim', type: 'string' },
  { envKey: 'EGEN_TENANT_ROOT_DOMAIN', windowKey: 'egenTenantRootDomain', type: 'string' },
  // Système de contexte organisationnel (Espace/Site) — recopie de EGEN_CTX_ENV_TO_WINDOW_KEY
  // (esm-app-shell/rspack.config.js), même ordre ; verrouillé par tools/env-bridge-drift.test.ts.
  { envKey: 'EGEN_CTX_MODE', windowKey: 'egenCtxMode', type: 'string' },
  { envKey: 'EGEN_CTX_DEFAULT_SPACE', windowKey: 'egenCtxDefaultSpace', type: 'string' },
  { envKey: 'EGEN_CTX_DEFAULT_SPACE_NAME', windowKey: 'egenCtxDefaultSpaceName', type: 'string' },
  { envKey: 'EGEN_CTX_DEFAULT_SITE_NAME', windowKey: 'egenCtxDefaultSiteName', type: 'string' },
  { envKey: 'EGEN_CTX_PRESET', windowKey: 'egenCtxPreset', type: 'string' },
  { envKey: 'EGEN_CTX_BOOTSTRAP_URL', windowKey: 'egenCtxBootstrapUrl', type: 'string' },
  { envKey: 'EGEN_CTX_ADMIN', windowKey: 'egenCtxAdmin', type: 'string' },
  { envKey: 'EGEN_CTX_ADMIN_PRIVILEGE', windowKey: 'egenCtxAdminPrivilege', type: 'string' },
  { envKey: 'EGEN_CTX_LOCK', windowKey: 'egenCtxLock', type: 'string' },
  { envKey: 'EGEN_CTX_PERSIST', windowKey: 'egenCtxPersist', type: 'string' },
  { envKey: 'EGEN_CTX_PERSIST_URL', windowKey: 'egenCtxPersistUrl', type: 'string' },
  { envKey: 'EGEN_CTX_REMEMBER', windowKey: 'egenCtxRemember', type: 'string' },
  { envKey: 'EGEN_CTX_URL_SYNC', windowKey: 'egenCtxUrlSync', type: 'string' },
  { envKey: 'EGEN_CTX_SPACE_PARAM', windowKey: 'egenCtxSpaceParam', type: 'string' },
  { envKey: 'EGEN_CTX_TENANT_SCOPED', windowKey: 'egenCtxTenantScoped', type: 'string' },
];

export interface DevelopArgs {
  port: number;
  host: string;
  backend: string;
  open: boolean;
  importmap: ImportmapDeclaration;
  routes: RoutesDeclaration;
  watchedRoutesPaths: Record<string, string>;
  spaPath: string;
  apiUrl: string;
  configUrls: Array<string>;
  configFiles: Array<string>;
  addCookie: string;
  supportOffline: boolean;
  /** Port local du hub de logs du terminal (voir utils/log-hub). */
  logsPort?: number;
}

export async function runDevelop(args: DevelopArgs, signal?: AbortSignal) {
  const {
    backend,
    host,
    port,
    open,
    importmap,
    routes,
    watchedRoutesPaths,
    configUrls,
    configFiles,
    addCookie,
    supportOffline,
    logsPort,
  } = args;
  const apiUrl = removeTrailingSlash(args.apiUrl);
  const spaPath = removeTrailingSlash(args.spaPath);
  const app = express();

  const localConfigUrlPrefix = '__local_config__';
  const localConfigUrls = configFiles.map((path) => `${spaPath}/${localConfigUrlPrefix}/${basename(path)}`);

  const require = createRequire(import.meta.url);
  const source = resolve(require.resolve('@egen-civitas/esm-app-shell/package.json'), '..', 'dist');
  const index = resolve(source, 'index.html');

  // @egen-civitas/esm-app-shell est un paquet npm PRÉ-COMPILÉ : son bundle a
  // déjà été construit (et process.env.EGEN_DEV_NO_AUTH/etc. figés
  // par rspack DefinePlugin) au moment du build du repo framework, bien
  // avant que `egen develop` ne tourne ici avec le .env de l'app
  // consommatrice. Un DefinePlugin ne peut plus aider — il faudrait rebuild
  // le shell à chaque session de dev de l'app consommatrice, ce qui n'arrive
  // jamais : `egen develop` se contente de le SERVIR tel quel
  // (express.static ci-dessous), jamais de le recompiler. Seule une valeur
  // posée sur `window` APRÈS le build, au moment où la page est réellement
  // servie, peut donc encore traverser cette frontière — voir
  // RUNTIME_BRIDGED_VARS en tête de fichier pour la liste des variables
  // concernées et isDevAuthBypassEnabled() dans
  // @egen-civitas/esm-api/src/dev-auth-bypass.ts pour un exemple de lecture
  // côté framework. resolvePublicEnv() applique la hiérarchie complète :
  // .env.defaults du framework < .env* du consommateur < process.env — donc
  // le consommateur peut surcharger n'importe laquelle de ces variables, en
  // totalité, simplement en la déclarant dans son propre .env.
  const publicEnv = resolvePublicEnv(process.cwd(), 'development');
  const runtimeWindowOverrides: Record<string, boolean | string> = {};
  for (const { envKey, windowKey, type } of RUNTIME_BRIDGED_VARS) {
    const raw = publicEnv[envKey];
    if (raw !== undefined) {
      runtimeWindowOverrides[windowKey] = type === 'boolean' ? raw === 'true' : raw;
    }
  }

  if (runtimeWindowOverrides.egenDevNoAuth) {
    logInfo("EGEN_DEV_NO_AUTH=true — bypass d'authentification actif (session admin fictive, sans backend).");
  }
  if (runtimeWindowOverrides.egenTenantMode && runtimeWindowOverrides.egenTenantMode !== 'off') {
    logInfo(`EGEN_TENANT_MODE=${runtimeWindowOverrides.egenTenantMode} — système multi-tenant actif.`);
  }
  if (runtimeWindowOverrides.egenCtxMode && runtimeWindowOverrides.egenCtxMode !== 'off') {
    logInfo(`EGEN_CTX_MODE=${runtimeWindowOverrides.egenCtxMode} — système de contexte (Espace/Site) actif.`);
  }

  // URL same-origin du flux de logs du terminal, lue par l'app de logs du shell.
  const logsPath = `${spaPath}/__egen_logs__`;
  if (logsPort) runtimeWindowOverrides.egenLogsUrl = logsPath;

  const indexContent = readFileSync(index, 'utf8')
    .replace(
      /<script>initializeSpa\([\s\S\n]*<\/script>/m,
      `<script>
      Object.assign(window, ${JSON.stringify(runtimeWindowOverrides)});
      initializeSpa({
        apiUrl: ${JSON.stringify(apiUrl)},
        spaPath: ${JSON.stringify(spaPath)},
        env: "development",
        offline: ${supportOffline},
        configUrls: ${JSON.stringify([...configUrls, ...localConfigUrls])},
      });
    </script>
  `,
    )
    .replace(/href="\/egen\/spa/g, `href="${spaPath}`)
    .replace(/src="\/egen\/spa/g, `src="${spaPath}`)
    .replace(/https:\/\/dev3\.egen\.org\/egen\/spa\/importmap\.json/g, `${spaPath}/importmap.json`);

  const swContent = supportOffline
    ? readFileSync(resolve(source, 'service-worker.js'), 'utf-8').replace(
        /https:\/\/dev3\.egen\.org\/egen\/spa\//g,
        `${spaPath}`,
      )
    : '';

  const pageUrl = `http://${host}:${port}${spaPath}`;

  // Set up routes. Note that different middlewares have different rules
  // about route precedence.
  //
  // HPM/createProxyMiddleware always takes top precedence, so we must
  // explicitly exclude routes that we want to use other handlers for.
  //
  // express.static respects normal route declaration order.

  // Flux de logs du terminal (SSE + historique) : proxy vers le hub local, avant le catch-all index.html
  if (logsPort) {
    app.use(
      logsPath,
      createProxyMiddleware({
        target: `http://127.0.0.1:${logsPort}`,
        changeOrigin: true,
        pathRewrite: { [`^${logsPath}`]: '' },
      }),
    );
  }

  // Route for custom `importmap.json` goes above static assets
  if (importmap.type === 'inline') {
    app.get(`${spaPath}/importmap.json`, (_, res) => {
      res.contentType('application/json').send(importmap.value);
    });
  }

  if (routes.type === 'inline') {
    let stringifiedRoutes = routes.value;
    if (watchedRoutesPaths && !!Object.keys(watchedRoutesPaths).length) {
      // watchedRoutesPath is keyed from package to path, but here we need to go from
      // path to package.
      const watchedRoutesByPath = Object.fromEntries(Object.entries(watchedRoutesPaths).map(([k, v]) => [v, k]));

      logInfo(`Watching routes.json for ${Object.keys(watchedRoutesPaths).join(', ')}`);
      // setup watchers for all the discovered routes.json files which update the in-memory map
      (await import('node-watch')).default(Object.keys(watchedRoutesByPath), { delay: 0 }, async (event, name) => {
        if (event === 'update') {
          const updatedApp = watchedRoutesByPath[name];
          if (updatedApp) {
            const jsonRoutes = JSON.parse(stringifiedRoutes);
            const version = jsonRoutes[updatedApp]?.version;
            jsonRoutes[updatedApp] = {
              ...JSON.parse(await readFile(name, 'utf8')),
              version,
            };
            stringifiedRoutes = JSON.stringify(jsonRoutes);
            logInfo(`Updated routes for ${updatedApp}`);
          }
        }
      });
    }

    app.get(`${spaPath}/routes.registry.json`, (_, res) => {
      res.contentType('application/json').send(stringifiedRoutes);
    });
  }

  // Route for custom `service-worker.js` before most things
  if (supportOffline) {
    app.get(`${spaPath}/service-worker.js`, (_, res) => {
      res.contentType('js').send(swContent);
    });
  }

  configFiles.forEach((file, i) => {
    const url = localConfigUrls[i];
    app.get(url, (_, res) => {
      res.contentType('application/json').send(readFileSync(resolve(process.cwd(), file)));
    });
  });

  // Escape the spaPath so it can be safely used in a regex
  const escapedSpaPath = spaPath.replace(/[|\\{}()[\]^$+*?.]/g, String.raw`\$&`).replace(/-/g, String.raw`\x2d`);

  // Return our custom `index.html` for all requests beginning with spaPath
  // and not ending in `.js`, `.woff`, `.woff2`, `.json`, or any two- or three-character
  // extension.
  const indexHtmlPathMatcher = new RegExp(String.raw`${escapedSpaPath}\/(?!.*\.(js|woff2?|json|.{2,3}$)).*$`);

  // Route for custom `index.html` goes above static assets
  app.get(indexHtmlPathMatcher, (_, res) => res.contentType('text/html').send(indexContent));

  // Return static assets for any request for which we have one, except importmap.json and index.html
  // Branding du projet client (favicon…) : servi AVANT le dist pré-compilé du shell, dont il remplace les
  // assets neutres du même nom. Un fichier absent du dossier retombe naturellement sur ceux du shell.
  const brandDir = resolveBrandDir(process.cwd(), 'development');
  if (brandDir) {
    logInfo(`Branding : assets de ${brandDir} servis à la place de ceux, neutres, de l'app-shell.`);
    app.use(spaPath, express.static(brandDir, { index: false }));
  }
  app.use(spaPath, express.static(source, { index: false }));

  // Proxy requests beginning with `apiUrl` but which should not serve `index.html`.
  // This may include the JS bundles when using an import map that refers to
  // JS bundles located at the same domain as `apiUrl`.
  app.use(
    apiUrl,
    createProxyMiddleware(
      (path) => {
        return new RegExp(`${apiUrl}/.*`).test(path) && !indexHtmlPathMatcher.test(path);
      },
      {
        target: backend,
        changeOrigin: true,
        onProxyReq(proxyReq) {
          if (addCookie) {
            const origCookie = proxyReq.getHeader('cookie');
            const newCookie = `${origCookie};${addCookie}`;
            proxyReq.setHeader('cookie', newCookie);
          }
        },
      },
    ),
  );

  const server = app.listen(port, host, () => {
    logInfo(`Listening at http://${host}:${port}`);
    logInfo(`SPA available at ${pageUrl}`);

    if (open) {
      import('open').then(({ default: open }) => {
        setTimeout(
          () =>
            open(pageUrl, { wait: false }).catch(() => {
              logWarn(
                `Unable to open "${pageUrl}" in browser. If you are running in a headless environment, please do not use the --open flag.`,
              );
            }),
          2000,
        );
      });
    }
  });

  signal?.addEventListener('abort', () => server.close());

  // Keep the promise pending so the runner process doesn't exit
  return new Promise<void>(() => {});
}
