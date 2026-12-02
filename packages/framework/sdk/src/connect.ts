import { EgenClient, connectToEgen, type ConnectOptions as EmbeddedOptions } from '@egen-civitas/esm-embed-client';
import { EmbedError, CAPABILITIES, CAPABILITY_IDS, type CapabilityId, type LifecycleState } from '@egen-civitas/esm-embed-protocol';
import { EgenApp, type EgenMode } from './app.js';
import { STANDALONE_CAPABILITIES, createStandaloneRuntime, type StandaloneOptions } from './standalone.js';

/** Transitions d'état et erreurs de protocole (spec §6 / §497) : `connecting` et `failed` n'existent qu'ici. */
export type DiagnosticEvent = { type: 'state'; state: LifecycleState } | { type: 'error'; error: EmbedError };

export interface ConnectOptions extends Omit<EmbeddedOptions, 'hostOrigins'> {
  /** Origines EXACTES du Shell. Obligatoire pour le mode embarqué ; sans elles, `auto` reste en mode autonome. */
  hostOrigins?: string[];
  /**
   * `auto` (défaut) : embarqué si la page est dans une iframe, autonome sinon ou si le Shell ne répond pas ;
   * `embedded` : exige le Shell (échec explicite sinon) ; `standalone` : n'essaie jamais de se connecter.
   */
  mode?: 'auto' | EgenMode;
  /** Capacités sans lesquelles l'app ne peut pas fonctionner : `connect()` échoue si l'une manque. */
  required?: CapabilityId[];
  /** Comportement hors Shell. */
  standalone?: StandaloneOptions;
  /** Reçoit les transitions d'état (`connecting` → `ready`/`standalone`/`failed` → …) et les erreurs de protocole. */
  onDiagnostic?: (e: DiagnosticEvent) => void;
}

const inIframe = (w?: unknown): boolean => {
  if (w !== undefined) return true; // fenêtre injectée (tests) : on suppose un hôte
  try {
    return typeof window !== 'undefined' && window.parent !== window;
  } catch {
    return true; // accès à window.parent refusé : on est bien dans un cadre d'une autre origine
  }
};

function localClient(options: ConnectOptions): EgenClient {
  const requested = (options.capabilities ?? CAPABILITY_IDS.filter((id) => CAPABILITIES[id].defaultGrant)).map((c) => (typeof c === 'string' ? c : (c.id as CapabilityId)));
  const ids = new Set<CapabilityId>([...requested, ...(options.required ?? [])]);
  const granted = [...ids]
    .filter((id) => STANDALONE_CAPABILITIES.includes(id))
    .map((id) => ({ id, version: CAPABILITIES[id].version, config: id === 'notifications' ? { exclusive: false } : {} }));
  const denied = [...ids].filter((id) => !STANDALONE_CAPABILITIES.includes(id)).map((id) => ({ id, reason: 'UNAVAILABLE' as const }));
  return new EgenClient({ connected: false, moduleName: options.moduleName, granted: granted as never, denied, rpc: createStandaloneRuntime({ moduleName: options.moduleName, ...options.standalone }) });
}

function enforceRequired(app: EgenApp, required: CapabilityId[] | undefined): EgenApp {
  const missing = (required ?? []).filter((id) => !app.has(id));
  if (missing.length) {
    app.close();
    throw new EmbedError('DENIED', `Capacités requises non accordées (${app.mode}) : ${missing.join(', ')}`);
  }
  return app;
}

/**
 * Point d'entrée unique du SDK. Retourne toujours une `EgenApp` utilisable, sauf si `required` n'est pas satisfait
 * ou si `mode: 'embedded'` est exigé sans Shell (erreurs typées `EgenError`).
 */
export async function connect(options: ConnectOptions): Promise<EgenApp> {
  const emit = (e: DiagnosticEvent) => {
    try {
      options?.onDiagnostic?.(e);
    } catch {
      /* un observateur ne casse jamais la connexion */
    }
  };
  emit({ type: 'state', state: 'connecting' });
  try {
    const app = await connectInner(options);
    emit({ type: 'state', state: app.state });
    app.client.lifecycle.onStateChange((state) => emit({ type: 'state', state }));
    app.client.lifecycle.onError((error) => emit({ type: 'error', error }));
    return app;
  } catch (e) {
    emit({ type: 'state', state: 'failed' });
    if (e instanceof EmbedError) emit({ type: 'error', error: e });
    throw e;
  }
}

async function connectInner(options: ConnectOptions): Promise<EgenApp> {
  if (!options || typeof options.moduleName !== 'string' || !options.moduleName) throw new EmbedError('INVALID_ARGS', 'connect : moduleName est obligatoire');
  const mode = options.mode ?? 'auto';
  const standalone = (note: string) => enforceRequired(new EgenApp(localClient(options), 'standalone', note), options.required);

  if (mode === 'standalone') return standalone('Mode autonome demandé explicitement.');

  const origins = options.hostOrigins;
  if (!origins || origins.length === 0) {
    if (mode === 'embedded') throw new EmbedError('INVALID_ARGS', 'connect : hostOrigins est obligatoire en mode embedded');
    return standalone('Aucune origine de Shell fournie (hostOrigins) : mode autonome.');
  }
  if (!inIframe(options.window)) {
    if (mode === 'embedded') throw new EmbedError('UNSUPPORTED_IN_MODE', "connect : mode embedded exigé mais la page n'est pas dans une iframe du Shell");
    return standalone("Page ouverte hors d'une iframe : mode autonome.");
  }

  const client = await connectToEgen({ ...options, hostOrigins: origins });
  if (client.connected) return enforceRequired(new EgenApp(client, 'embedded'), options.required);
  if (mode === 'embedded') throw new EmbedError('TIMEOUT', `Aucune réponse du Shell pour « ${options.moduleName} » (voir les pistes de diagnostic dans la console)`);
  return standalone("Le Shell n'a pas répondu à la poignée de main : mode autonome.");
}
