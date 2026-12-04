#!/usr/bin/env node

import yargs, { type Argv } from 'yargs';
import { fork } from 'child_process';
import { resolve } from 'node:path';
import {
  BRAND_DIR_ENV,
  getAvailablePort,
  getImportmapAndRoutes,
  isPortAvailable,
  startLogHub,
  childColorEnv,
  getLogHub,
  logFail,
  mergeImportmapAndRoutes,
  proxyImportmapAndRoutes,
  resolveBrandDir,
  resolvePackages,
  runProject,
  trimEnd,
} from './utils';

import type * as commands from './commands';

/**
 * Port explicite de l'URL du backend (ex. 8082 pour http://localhost:8082), à réserver : les serveurs de
 * dev des apps sont alloués à partir de `port + 1` et ne doivent JAMAIS prendre le port du backend, même
 * s'il n'est pas (encore) démarré. Sinon l'import map d'une app dont l'URL est « backend » est réécrite en
 * chemin relatif par proxyImportmapAndRoutes et l'app est introuvable (404).
 */
function backendPorts(backend: string): number[] {
  try {
    const port = Number(new URL(backend).port);
    return Number.isInteger(port) && port > 0 ? [port] : [];
  } catch {
    return [];
  }
}

const runner = resolve(import.meta.dirname, `runner.js`);
const root = resolve(import.meta.dirname, '..');

// Chargées à la demande : `check-app`/`manifest`/`create` embarquent TypeScript et l'outillage du SDK, inutiles (et coûteux au
// démarrage) pour `start`, `develop`, `build` et `assemble`. Les listes ci-dessous sont vérifiées contre `create.ts` par un test.
const CREATE_FRAMEWORKS = ['react', 'vue', 'vanilla'] as const;
const CREATE_INTEGRATIONS = ['embedded', 'native', 'webcomponent'] as const;
const actions = () => import('./commands/cli-actions');

type Commands = typeof commands;
type CommandNames = keyof Commands;

function runCommand<T extends CommandNames>(type: T, args: Parameters<Commands[T]>[0]) {
  const hub = type === 'runDevelop' ? getLogHub() : undefined;
  // Le dossier de branding est résolu ICI, dans le processus parent : `runBuild` s'exécute depuis `root`
  // (dans node_modules), où un chemin relatif ne désignerait plus rien.
  const env = { ...(hub ? childColorEnv() : process.env) };
  const brandDir = resolveBrandDir(process.cwd(), type === 'runBuild' ? 'production' : 'development');
  if (brandDir) {
    env[BRAND_DIR_ENV] = brandDir;
  } else {
    delete env[BRAND_DIR_ENV];
  }
  const ps = fork(runner, [], { cwd: type === 'runBuild' ? root : process.cwd(), silent: !!hub, env });
  hub?.attachChild(ps, 'egen-develop');

  ps.send({
    type,
    args,
  });

  ps.on('exit', (code) => process.exit(code || 0));
}

export function buildCli(y: Argv) {
  y.command(
    'develop',
    'Starts a new frontend module development session with the Egen app shell.',
    (argv) =>
      argv
        .option('port', {
          describe: 'The port where the dev server should run. Defaults to 8081, or the next available port.',
          type: 'number',
        })
        .option('host', {
          default: 'localhost',
          describe: 'The host name or IP for the server to use.',
          type: 'string',
        })
        .option('backend', {
          default: 'http://localhost:8082',
          describe: 'The backend to proxy API requests to.',
          type: 'string',
          coerce: (arg) => (arg.endsWith('/') ? arg.slice(0, -1) : arg),
        })
        .option('add-cookie', {
          default: '',
          describe: 'Additional cookies to provide when proxying.',
          type: 'string',
        })
        .option('spa-path', {
          default: '/egen-civitas/spa/',
          describe: 'The path of the application on the target server.',
          type: 'string',
        })
        .option('api-url', {
          default: '/egen-civitas/',
          describe: 'The URL of the API. Can be a path if the API is on the same target server.',
          type: 'string',
        })
        .option('open', {
          default: true,
          describe: 'Immediately opens the SPA page URL in the browser.',
          type: 'boolean',
        })
        .option('config-url', {
          default: [],
          describe: 'The URL to a valid frontend configuration. Can be used multiple times.',
          type: 'array',
          string: true,
        })
        .option('config-file', {
          default: [],
          describe: 'The path to a frontend configuration file. Can be used multiple times.',
          type: 'array',
          string: true,
        })
        .option('sources', {
          describe:
            'Runs the projects from the provided source directories. Can be used multiple times. Defaults to the current directory if neither --sources nor --packages is specified.',
          type: 'array',
          string: true,
        })
        .option('packages', {
          default: [],
          describe:
            'Runs the projects by package name, resolved from the current workspace. Can be used multiple times.',
          type: 'array',
          string: true,
        })
        .option('shared-dependencies', {
          default: [],
          describe: 'The additional shared dependencies besides the ones from the app shell.',
          type: 'array',
        })
        .option('importmap', {
          default: 'importmap.json',
          describe:
            'The import map to use. Can be a path to a valid import map to be taken literally, an URL, or a fixed JSON object.',
          type: 'string',
        })
        .option('routes', {
          default: 'routes.registry.json',
          describe:
            'The routes.registry.json file to use. Can be a path to a valid routes registry to be taken literally, an URL, or a fixed JSON object.',
          type: 'string',
        })
        .option('support-offline', {
          default: false,
          describe: 'Determines if a service worker should be installed for offline support.',
          type: 'boolean',
        })
        .option('use-rspack', {
          default: undefined,
          describe:
            "Set this flag to force the CLI to attempt to use the Rspack Dev Server. Note that this will fail if the project you are using it in doesn't use Rspack.",
          type: 'boolean',
        }),
    async (args) => {
      let port: number;
      if (args.port === undefined) {
        port = await getAvailablePort(8081);
      } else {
        // handle case where user has specified a port to run on
        if (!(await isPortAvailable(args.port))) {
          console.error(`Error: Port ${args.port} is already in use. Please choose a different port.`);
          process.exit(1);
        }
        port = args.port;
      }

      let resolvedFromPackages: string[] = [];
      if (args.packages.length > 0) {
        try {
          resolvedFromPackages = await resolvePackages(args.packages);
        } catch (e) {
          logFail((e as Error).message);
          process.exit(1);
        }
      }

      const explicitSources = args.sources ?? [];
      const combined = [...explicitSources, ...resolvedFromPackages];

      // De-duplicate by resolved absolute path
      const seen = new Set<string>();
      const deduplicated = combined.filter((s) => {
        const abs = resolve(s);
        if (seen.has(abs)) return false;
        seen.add(abs);
        return true;
      });

      const sources = deduplicated.length > 0 ? deduplicated : ['.'];

      // Hub de logs : doit démarrer avant les serveurs de dev pour capter toute leur sortie.
      let logsPort: number | undefined;
      try {
        logsPort = (await startLogHub()).port;
      } catch {
        // pas de hub : le terminal fonctionne normalement, sans diffusion des logs
      }

      const importmapAndRoutes = await getImportmapAndRoutes(args.importmap, args.routes, port);
      // Les ports du backend sont réservés : un serveur de dev d'app ne doit jamais s'y voir allouer.
      const locallyRun = await runProject(port, sources, args['use-rspack'], backendPorts(args.backend));

      runCommand('runDevelop', {
        configUrls: args['config-url'],
        configFiles: args['config-file'],
        ...args,
        port,
        logsPort,
        ...proxyImportmapAndRoutes(
          await mergeImportmapAndRoutes(importmapAndRoutes, locallyRun, args.backend, args.spaPath),
          args.backend,
          args.spaPath,
          // Apps started locally must never be rewritten as if they were served by the backend.
          Object.keys(locallyRun.importMap),
        ),
      });
    },
  );

  y.command(
    'build',
    'Builds a new app shell.',
    (argv) =>
      argv
        .option('target', {
          default: 'dist',
          describe: 'The target directory where the build artifacts will be stored.',
          type: 'string',
          coerce: (arg) => resolve(process.cwd(), arg),
        })
        .option('registry', {
          alias: 'reg',
          default: 'https://registry.npmjs.org/',
          describe: 'The NPM registry used for getting the packages.',
          type: 'string',
        })
        .option('fresh', {
          default: false,
          describe: 'Whether to clear the output directory before running the build.',
          type: 'boolean',
        })
        .option('support-offline', {
          default: false,
          describe: 'Determines if a service worker should be installed for offline support.',
          type: 'boolean',
        })
        .option('build-config', {
          describe: 'Path to the SPA build config JSON',
          type: 'string',
          coerce: (arg) => resolve(process.cwd(), arg),
        })
        .option('spa-path', {
          default: '/egen-civitas/spa/',
          describe: 'The path of the application on the target server.',
          type: 'string',
        })
        .option('page-title', {
          default: 'Egen',
          describe: 'The title of the web app usually displayed in the browser tab.',
        })
        .option('api-url', {
          default: '/egen-civitas/',
          describe: 'The URL of the API. Can be a path if the API is on the same target server.',
          type: 'string',
        })
        .option('config-url', {
          default: [],
          describe:
            'The URL to a frontend configuration. Can be used multiple times. Resolved by the client during initialization.',
          type: 'array',
          string: true,
        })
        .option('config-path', {
          default: [],
          describe:
            'The path to a frontend configuration file. Can be used multiple times. The file is copied directly into the build directory.',
          type: 'array',
          coerce: (arg: Array<string>) => arg.map((p) => resolve(process.cwd(), p)),
        })
        .option('importmap', {
          default: undefined,
          describe:
            'The import map to use. Can be a path to an import map to be taken literally, an URL, or a fixed JSON object.',
          type: 'string',
        })
        .option('routes', {
          default: undefined,
          describe:
            'The routes registry to use. Can be a path to an routes registry to be taken literally, an URL, or a fixed JSON object.',
          type: 'string',
        })
        .option('default-locale', {
          default: '',
          describe:
            "The locale to use as a default for this build of the app shell. Should be a value that's valid to use in an HTML lang attribute, e.g., en or en_GB.",
          type: 'string',
        })
        .option('env', {
          default: 'production',
          describe: 'The environment to build for. e.g., development, production.',
          type: 'string',
        })
        .option('platform', {
          default: 'web',
          choices: ['web', 'android', 'ios'],
          describe:
            'The target platform of the build. `android` and `ios` produce a self-contained, locked-down SPA for a native host (requires an absolute https API URL and inline importmap/routes).',
          type: 'string',
        })
        .option('asset', {
          default: [],
          describe:
            "The path to CSS or JS assets to copy into 'assets/' in the build directory, and include as <link> and <script> tags in the generated HTML. Can be used multiple times.",
          type: 'array',
          coerce: (arg: Array<string>) => arg.map((p) => resolve(process.cwd(), p)),
        }),
    async (args) =>
      runCommand('runBuild', {
        ...args,
        configUrls: args['config-url'],
        configPaths: args['config-path'],
        assets: args['asset'],
        // yargs ne type pas `choices` : la valeur est déjà restreinte à web | android | ios à l'exécution.
        platform: args.platform as 'web' | 'android' | 'ios',
      }),
  );

  y.command(
    'assemble',
    'Assembles an import map incl. all required resources.',
    (argv) =>
      argv
        .option('target', {
          default: 'dist',
          description: 'The target directory where the gathered artifacts will be stored.',
          type: 'string',
          coerce: (arg) => resolve(process.cwd(), arg),
        })
        .option('registry', {
          alias: 'reg',
          default: '',
          description: 'The NPM registry used for getting the packages.',
          type: 'string',
          coerce: (arg) => trimEnd(arg, '/'),
        })
        .option('config', {
          default: ['spa-build-config.json'],
          description: 'Path to a SPA assemble config JSON.',
          type: 'array',
          coerce: (arg: Array<string>) => arg.map((p) => resolve(process.cwd(), p)),
        })
        .option('config-file', {
          default: [],
          describe:
            'Reference to a frontend configuration file. Can be used multiple times. Configurations are merged in the order specified into egen-config.json.',
          type: 'array',
          coerce: (arg: Array<string>) => arg.map((p) => resolve(process.cwd(), p)),
        })
        .option('hash-files', {
          default: false,
          alias: ['hasn', 'hash-importmap'],
          description:
            'Determines whether to include a content-specific hash for the generated JSON files. This is useful if you want to be able to cache those files.',
          type: 'boolean',
        })
        .option('fresh', {
          default: false,
          description: 'Determines if the output directory should be cleaned before the run.',
          type: 'boolean',
        })
        .option('manifest', {
          default: false,
          description: 'Whether to output a manifest',
          type: 'boolean',
        })
        .option('build-routes', {
          default: true,
          description: 'Whether to compile all module routes.json into a master routes.json',
          type: 'boolean',
        })
        .option('mode', {
          choices: ['config', 'survey'],
          default: 'survey',
          description:
            'The source of the frontend modules to assemble. `config` uses a configuration file specified via `--config`. `survey` starts an interactive command-line survey.',
          type: 'string',
        }),
    (args) => runCommand('runAssemble', { ...args, configFiles: args['config-file'] }),
  );

  y.command(
    'check-app [path]',
    "Vérifie une app EGEN : conventions natives (nom, browser, ./start, routes.json ↔ exports), déclaration embarquée (egen-config.json), dépréciations et contrôles de sécurité. Code de sortie 1 s'il y a une erreur.",
    (argv) =>
      argv
        .positional('path', { type: 'string', default: '.', describe: "Racine du projet à vérifier." })
        .option('config', { type: 'string', describe: 'Chemin de la déclaration embarquée (défaut : egen-config.json ou public/egen-config.json).' })
        .option('shell-origin', { type: 'string', describe: "Origine du Shell (ex. https://egen.exemple.org) : active le contrôle d'intégration en iframe." })
        .option('probe', { type: 'boolean', default: false, describe: "Interroge l'URL de l'app (frame-ancestors, X-Frame-Options, /egen-config.json)." })
        .option('allow-insecure-localhost', { type: 'boolean', default: false, describe: 'Accepte http://localhost pour le développement.' })
        .option('strict', { type: 'boolean', default: false, describe: 'Les avertissements font aussi échouer la commande.' })
        .option('json', { type: 'boolean', default: false, describe: 'Sortie JSON (CI).' }),
    async (args) => {
      process.exitCode = await (await actions()).runCheckApp({ path: args.path, config: args.config, shellOrigin: args['shell-origin'], probe: args.probe, allowInsecureLocalhost: args['allow-insecure-localhost'], strict: args.strict, json: args.json });
    },
  );

  y.command(
    'manifest <action> [file]',
    'Outils de la déclaration embarquée egen-config.json. Action : validate (même validation que le Shell).',
    (argv) =>
      argv
        .positional('action', { type: 'string', choices: ['validate'] as const, demandOption: true })
        .positional('file', { type: 'string', default: 'egen-config.json', describe: 'Chemin de la déclaration.' })
        .option('allow-insecure-localhost', { type: 'boolean', default: false })
        .option('json', { type: 'boolean', default: false, describe: 'Sortie JSON (CI).' }),
    async (args) => {
      process.exitCode = (await actions()).runManifestValidate({ file: args.file, allowInsecureLocalhost: args['allow-insecure-localhost'], json: args.json });
    },
  );

  y.command(
    'create <name>',
    'Crée une app EGEN à partir d\'un gabarit versionné (embarquée : React, Vue ou JavaScript natif).',
    (argv) =>
      argv
        .positional('name', { type: 'string', demandOption: true, describe: 'Nom du projet et du module (minuscules, chiffres, tirets).' })
        .option('framework', { type: 'string', choices: [...CREATE_FRAMEWORKS], default: 'react' })
        .option('integration', { type: 'string', choices: [...CREATE_INTEGRATIONS], default: 'embedded', describe: 'Seule « embedded » est disponible pour le moment.' })
        .option('dir', { type: 'string', describe: 'Répertoire à créer (défaut : ./<name>).' })
        .option('title', { type: 'string', describe: 'Titre affiché (défaut : le nom).' }),
    async (args) => {
      process.exitCode = (await actions()).runCreate({ name: args.name, framework: args.framework as never, integration: args.integration as never, dir: args.dir, title: args.title });
    },
  );

  y.command(
    ['start', '$0'],
    'Starts the app shell using the provided configuration. This uses express for serving static files with some proxy middleware.',
    (argv) =>
      argv
        .number('port')
        .default('port', 8081)
        .describe('port', 'The port where the dev server should run.')
        .string('host')
        .default('host', 'localhost')
        .describe('host', 'The host name or IP for the server to use.')
        .string('backend')
        .default('backend', 'http://localhost:8082/')
        .describe('backend', 'The backend to proxy API requests to.')
        .string('add-cookie')
        .default('add-cookie', '')
        .describe('add-cookie', 'Additional cookies to provide when proxying.')
        .boolean('open')
        .default('open', false)
        .describe('open', 'Immediately opens the SPA page URL in the browser.'),
    (args) =>
      runCommand('runStart', {
        ...args,
      }),
  );

  return y
    .epilog(
      'The SPA assemble config JSON is a JSON file, typically `spa-assemble-config.json`, which defines parameters for the `build` and `assemble` ' +
        'commands. The keys used by `build` are:\n' +
        '  `apiUrl`, `spaPath`, `configPaths`, `configUrls`, `importmap`, `pageTitle`, and `supportOffline`;\n' +
        'each of which is equivalent to the corresponding command line argument (see `egen build --help`). ' +
        'Multiple values provided to `configPaths` and `configUrls` should be comma-separated.\n' +
        'The keys used by `assemble` are:\n' +
        '  frontendModules  \tAn object which specifies which frontend modules to include. It should have package names ' +
        'for keys and versions for values.\n' +
        '  publicUrl  \tThe URL at which the frontend modules will be made available. Can be relative to the importmap. ' +
        'Defaults to `.` (which means they will be colocated with the import map).\n\n' +
        'For more information visit https://github.com/egen-civitas/egen-esm-core.',
    )
    .help()
    .demandCommand()
    .strict();
}

// In ESM, the yargs default export is a factory function, not a pre-invoked Argv instance.
// eslint-disable-next-line @typescript-eslint/no-unused-expressions
buildCli(yargs(process.argv.slice(2))).argv;
