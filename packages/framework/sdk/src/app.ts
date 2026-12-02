import type { EgenClient } from '@egen-civitas/esm-embed-client';
import type { CapabilityDenied, CapabilityId, LifecycleState } from '@egen-civitas/esm-embed-protocol';
import { SDK_VERSION } from './version.js';

export type EgenMode = 'embedded' | 'standalone';

export interface Diagnosis {
  mode: EgenMode;
  state: LifecycleState;
  /** `true` seulement si une connexion au Shell est établie. */
  connected: boolean;
  moduleName: string;
  sdkVersion: string;
  protocol: number | undefined;
  granted: string[];
  denied: CapabilityDenied[];
  /** Dernière durée aller-retour observée avec le Shell (ms) ; absente avant le premier échange réussi. */
  rttMs?: number;
  /** Dernières erreurs de transport (code, date, capacité) — jamais de contenu. */
  recentErrors: Array<{ code: string; ts: number; capability?: string }>;
  /** Pistes lisibles pour comprendre un comportement inattendu. */
  hints: string[];
}

/**
 * Application connectée à EGEN. Même surface quel que soit le mode : le code de l'app ne change pas selon qu'elle tourne
 * dans le Shell (`embedded`) ou seule (`standalone`). `client` donne accès au client embarqué sous-jacent (échappatoire).
 */
export class EgenApp {
  readonly mode: EgenMode;
  readonly sdkVersion = SDK_VERSION;
  readonly client: EgenClient;

  readonly tenant: EgenClient['tenant'];
  readonly locale: EgenClient['locale'];
  readonly navigation: EgenClient['navigation'];
  readonly events: EgenClient['events'];
  readonly notifications: EgenClient['notifications'];
  readonly dialogs: EgenClient['dialogs'];
  readonly flags: EgenClient['flags'];
  readonly config: EgenClient['config'];
  readonly telemetry: EgenClient['telemetry'];
  readonly lifecycle: EgenClient['lifecycle'];
  readonly extensions: EgenClient['extensions'];

  constructor(client: EgenClient, mode: EgenMode, private readonly note?: string) {
    this.client = client;
    this.mode = mode;
    this.tenant = client.tenant;
    this.locale = client.locale;
    this.navigation = client.navigation;
    this.events = client.events;
    this.notifications = client.notifications;
    this.dialogs = client.dialogs;
    this.flags = client.flags;
    this.config = client.config;
    this.telemetry = client.telemetry;
    this.lifecycle = client.lifecycle;
    this.extensions = client.extensions;
  }

  get moduleName(): string {
    return this.client.moduleName;
  }
  /** Connexion au Shell établie (toujours `false` en mode autonome). */
  get connected(): boolean {
    return this.client.connected;
  }
  /** État du cycle de vie (spec §6.1). */
  get state(): LifecycleState {
    return this.client.lifecycle.state;
  }
  get closed(): boolean {
    return this.client.closed;
  }
  /** Le Core affiche-t-il seul les notifications de l'app ? (voir `EgenClient.coreDisplaysNotifications`). */
  get coreDisplaysNotifications(): boolean {
    return this.client.coreDisplaysNotifications;
  }

  has(id: CapabilityId): boolean {
    return this.client.has(id);
  }
  get capabilities(): { granted: CapabilityId[]; denied: CapabilityDenied[] } {
    return { granted: this.client.capabilities.map((g) => g.id), denied: this.client.denied };
  }

  /** Notification sans doublon : Core si disponible, sinon `local`. */
  notify: EgenClient['notify'] = (toast, local) => this.client.notify(toast, local);

  diagnose(): Diagnosis {
    const denied = this.client.denied;
    const hints: string[] = [];
    if (this.mode === 'standalone') hints.push(this.note ?? "Mode autonome : l'app n'est pas connectée au Shell EGEN.");
    for (const d of denied) {
      if (d.reason === 'NOT_APPROVED') hints.push(`« ${d.id} » : non approuvée par l'opérateur (external-apps.json).`);
      else if (d.reason === 'UNAVAILABLE') hints.push(`« ${d.id} » : le Shell ne sert pas cette capacité (hôte plus ancien ?).`);
      else if (d.reason === 'VERSION') hints.push(`« ${d.id} » : version de capacité non prise en charge par le Shell.`);
      else hints.push(`« ${d.id} » : inconnue du Shell (SDK plus récent que le Shell ?).`);
    }
    const obs = this.client.diagnostics();
    return { mode: this.mode, state: this.state, ...(obs.rttMs !== undefined ? { rttMs: obs.rttMs } : {}), recentErrors: [...obs.recentErrors], connected: this.connected, moduleName: this.moduleName, sdkVersion: this.sdkVersion, protocol: this.client.protocol, granted: this.capabilities.granted, denied, hints };
  }

  close(): void {
    this.client.close();
  }
}
