import { EmbedError, expandIntentPath, validateManifest } from '@egen-civitas/esm-embed-protocol';
import type { ApprovedGrants, CapabilityId, EmbedManifest, GrantConfig } from '@egen-civitas/esm-embed-protocol';
import { createTestHost } from '@egen-civitas/esm-embed-testing';
import type { CallRecord, TestHost, TestHostOptions } from '@egen-civitas/esm-embed-testing';
import type { EgenApp, EgenMode } from './app.js';
import { connect } from './connect.js';
import type { StandaloneOptions } from './standalone.js';

export type { CallRecord, TestHostOptions };

export interface TestShellOptions extends Omit<TestHostOptions, 'moduleName' | 'manifestCapabilities' | 'manifestIframe' | 'approved' | 'config' | 'intents'> {
  /** Manifeste de l'app, validé comme le fait le Shell (`validateManifest`) : un manifeste invalide fait échouer `createTestShell`. */
  manifest: EmbedManifest;
  /** `embedded` (défaut) : app reliée à un vrai `HostConnection` en mémoire ; `standalone` : même app hors Shell. */
  mode?: EgenMode;
  /**
   * Plafond approuvé par l'opérateur. Défaut : ce que le manifeste demande (le cas « tout est approuvé ») ;
   * passez `{}` pour ne rien approuver au-delà des capacités « par défaut », ou un plafond plus étroit pour tester un refus.
   */
  grants?: ApprovedGrants;
  /** Capacités demandées par l'app à `connect()` (défaut : celles du manifeste). */
  capabilities?: CapabilityId[];
  required?: CapabilityId[];
  /** Mode `standalone` uniquement : comportement local de l'app hors Shell. */
  standalone?: StandaloneOptions;
  /**
   * Table d'intents du Shell simulé. Défaut : si le manifeste déclare `provides`, ses propres intents sont servis
   * (`objet-action` → `/<route><chemin>` avec les paramètres `:nom` remplacés), comme le fait un Shell qui les a approuvés.
   * `false` : aucune table (`navigation.intent` non servie) ; une fonction : table de votre choix (chemin du Shell ou `null`).
   */
  intents?: false | TestHostOptions['intents'];
  /**
   * Fait avancer le temps de VOTRE exécuteur de tests (ex. `(ms) => vi.advanceTimersByTimeAsync(ms)` avec les faux timers de Vitest).
   * Absent : `advance(ms)` attend réellement `ms` millisecondes.
   */
  advanceTimers?: (ms: number) => unknown | Promise<unknown>;
}

export interface TestShell {
  readonly mode: EgenMode;
  /** L'app sous test, connectée par `connect()` dans le mode choisi. */
  readonly app: EgenApp;
  /** Journal des services du Shell sollicités (vide en mode `standalone`). */
  readonly calls: ReadonlyArray<CallRecord>;
  readonly notifications: TestHost['notifications'];
  readonly published: TestHost['published'];
  /** Avertissements du shell de test (ex. paramètres d'intent ignorés) : un vrai Shell les écarte sans bruit. */
  readonly warnings: ReadonlyArray<string>;
  /** Droits d'iframe effectifs (`demande ∩ plafond`). */
  readonly iframe: TestHost['iframe'];
  /**
   * Remplace à chaud le comportement d'une capacité DÉJÀ servie (`{ locale: {...} }`). Un fournisseur facultatif (`environment`,
   * `locale.set`, `dialogs.alert`…) doit être donné dans `providers` à la création : la table des capacités est figée à la poignée de main.
   */
  provide(p: TestHostOptions['providers']): void;
  /** Pousse un changement vers l'app comme le ferait le Shell (mode `embedded` ; `UNSUPPORTED_IN_MODE` en `standalone`). */
  readonly emit: TestHost['emit'];
  /** Coupe la liaison côté Shell : les appels suivants sont rejetés (mode `embedded`). */
  hostDown(): void;
  /** Avance le temps (timeouts, battement) via `advanceTimers`, sinon attend réellement. */
  advance(ms: number): Promise<void>;
  /** Ferme l'app et libère le Shell simulé. Idempotent. */
  destroy(): void;
}

/** Table d'intents du shell de test : celle de l'appelant, aucune (`false`), ou les `provides` du manifeste. */
function intentTable(choice: TestShellOptions['intents'], manifest: EmbedManifest, warnings: string[]): TestHostOptions['intents'] {
  if (choice === false) return undefined;
  if (typeof choice === 'function') return choice;
  if (!manifest.provides?.length) return undefined;
  return (slug, params) => {
    const provided = manifest.provides!.find((p) => p.intent === slug);
    if (!provided) return null;
    const r = expandIntentPath(provided.path, params, provided.query);
    if (!r.ok) throw new EmbedError('INVALID_ARGS', `Intent ${slug} : ${r.reason}`);
    // Un Shell réel écarte ces paramètres sans bruit : le shell de test les signale pour que la perte se voie en développement.
    if (r.ignored.length) warnings.push(`Intent ${slug} : paramètre(s) ignoré(s) (ni dans le chemin ni dans « provides[].query ») : ${r.ignored.join(', ')}`);
    return r.path === '/' ? `/${manifest.route}` : `/${manifest.route}${r.path}`;
  };
}

const unsupported = (what: string) => () => {
  throw new EmbedError('UNSUPPORTED_IN_MODE', `${what} : sans objet en mode autonome (aucun Shell simulé)`);
};

/**
 * Shell simulé pour tester une app EGEN dans n'importe quel mode, sans navigateur ni Core. Une `grants` fixée à la création :
 * les droits sont négociés à la poignée de main (le protocole n'a pas de révocation à chaud) — pour tester un autre plafond,
 * créez un autre shell.
 *
 * ```ts
 * const shell = await createTestShell({ manifest, locale: 'fr' });
 * await shell.app.notifications.show({ kind: 'info', title: 'Bonjour' });
 * expect(shell.notifications).toHaveLength(1);
 * shell.destroy();
 * ```
 */
export async function createTestShell(opts: TestShellOptions): Promise<TestShell> {
  const checked = validateManifest(opts.manifest, { allowInsecureLocalhost: true });
  if (!checked.ok) throw new EmbedError('INVALID_ARGS', `createTestShell : manifeste invalide — ${checked.errors.join(' ; ')}`);
  const manifest = checked.manifest;
  const mode: EgenMode = opts.mode ?? 'embedded';
  const capabilities = opts.capabilities ?? (Object.keys(manifest.capabilities) as CapabilityId[]);
  const advance = async (ms: number) => {
    if (opts.advanceTimers) await opts.advanceTimers(ms);
    else await new Promise((r) => setTimeout(r, ms));
  };

  if (mode === 'standalone') {
    const app = await connect({ moduleName: manifest.name, mode: 'standalone', capabilities, required: opts.required, standalone: { locales: manifest.locales, tenantId: opts.tenant?.id, locale: opts.locale, config: manifest.config, flags: opts.flags, ...opts.standalone } });
    return {
      mode,
      app,
      calls: [],
      notifications: [],
      published: [],
      warnings: [],
      iframe: { sandbox: [], allow: [] },
      provide: unsupported('provide'),
      emit: { tenant: unsupported('emit.tenant'), locale: unsupported('emit.locale'), extensions: unsupported('emit.extensions'), config: unsupported('emit.config'), event: unsupported('emit.event'), goto: unsupported('emit.goto'), visibility: unsupported('emit.visibility') },
      hostDown: unsupported('hostDown'),
      advance,
      destroy: () => app.close(),
    };
  }

  const approved: ApprovedGrants = opts.grants ?? (Object.fromEntries(Object.entries(manifest.capabilities).map(([k, v]) => [k, (v ?? {}) as GrantConfig])) as ApprovedGrants);
  const warnings: string[] = [];
  const host = createTestHost({ ...opts, intents: intentTable(opts.intents, manifest, warnings), moduleName: manifest.name, manifestCapabilities: manifest.capabilities, manifestIframe: manifest.iframe, approved, config: manifest.config });
  let app: EgenApp;
  try {
    app = await connect({ ...host.connectOptions, mode: 'embedded', capabilities, required: opts.required });
  } catch (e) {
    host.destroy();
    throw e;
  }
  let destroyed = false;
  return {
    mode,
    app,
    calls: host.calls,
    notifications: host.notifications,
    published: host.published,
    warnings,
    iframe: host.iframe,
    provide: (p) => void Object.assign(host.providers, p),
    emit: host.emit,
    hostDown: () => host.hostDown(),
    advance,
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      app.close();
      host.destroy();
    },
  };
}
