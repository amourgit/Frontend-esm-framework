/**
 * Faux connecteurs : simulent le plan **Provider** (les services métier qu'appelle la passerelle
 * de capacités), pour tester sans service réel. Un connecteur porte un descripteur de capacité
 * (validé à l'enregistrement) et répond avec un `ActionResult` normalisé.
 */
import { ERROR_CODES, validateCapabilityDescriptor } from '@egen-civitas/esm-agent-protocol';
import type { ActionResult, CapabilityDescriptor, ErrorCode } from '@egen-civitas/esm-agent-protocol';

export interface FakeConnectorOptions {
  /** Descripteur de la capacité. Doit être valide et du plan `provider`. */
  descriptor: CapabilityDescriptor;
  /** Traitement métier simulé. Reçoit les paramètres ; son résultat devient `data`. */
  handler?: (params: Record<string, unknown>) => unknown | Promise<unknown>;
  /** Retard de réponse (ms). */
  latencyMs?: number;
  /** Fait échouer chaque appel avec ce code de l'annexe E (ex. `PROVIDER_UNAVAILABLE`). */
  failWith?: { code: ErrorCode; message?: string };
}

export interface ConnectorCall {
  params: Record<string, unknown>;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Résultat d'échec normalisé : `retryable` découle de la colonne « Nouvel essai ? » de l'annexe E. */
export function failure(code: ErrorCode, message: string, durationMs = 0): ActionResult {
  return { ok: false, error: { code, message, retryable: ERROR_CODES[code].retryable === 'yes' }, durationMs };
}

export class FakeConnector {
  readonly descriptor: CapabilityDescriptor;
  /** Appels reçus, dans l'ordre. */
  readonly calls: ConnectorCall[] = [];
  latencyMs: number;
  failWith: FakeConnectorOptions['failWith'];
  private readonly handler: NonNullable<FakeConnectorOptions['handler']>;

  constructor(options: FakeConnectorOptions) {
    const error = validateCapabilityDescriptor(options.descriptor);
    if (error !== null) throw new Error(`Descripteur invalide : ${error}`);
    if (options.descriptor.plane !== 'provider') {
      throw new Error('Un faux connecteur simule le plan « provider » : descripteur du plan « interface » refusé');
    }
    this.descriptor = options.descriptor;
    this.handler = options.handler ?? (() => ({}));
    this.latencyMs = options.latencyMs ?? 0;
    this.failWith = options.failWith;
  }

  /** Exécute la capacité. Ne lève jamais : toute erreur devient un `ActionResult` en échec. */
  async invoke(params: Record<string, unknown>): Promise<ActionResult> {
    const started = Date.now();
    this.calls.push({ params });
    if (this.latencyMs > 0) await sleep(this.latencyMs);
    const elapsed = (): number => Date.now() - started;

    const schema = this.descriptor.parameters as { required?: string[] };
    const missing = (schema.required ?? []).find((name) => params[name] === undefined);
    if (missing !== undefined)
      return failure('INPUT_INVALID', `Paramètre obligatoire absent : « ${missing} »`, elapsed());

    if (this.failWith) return failure(this.failWith.code, this.failWith.message ?? this.failWith.code, elapsed());

    try {
      const data = await this.handler(params);
      return { ok: true, data, durationMs: elapsed() };
    } catch (error) {
      return failure('PROVIDER_FAILED', error instanceof Error ? error.message : String(error), elapsed());
    }
  }
}

/** Ensemble de faux connecteurs, adressés par identifiant de capacité. */
export class FakeConnectorRegistry {
  private readonly connectors = new Map<string, FakeConnector>();

  register(options: FakeConnectorOptions): FakeConnector {
    const connector = new FakeConnector(options);
    this.connectors.set(connector.descriptor.id, connector);
    return connector;
  }

  get(capabilityId: string): FakeConnector | undefined {
    return this.connectors.get(capabilityId);
  }

  /** Descripteurs de toutes les capacités enregistrées (de quoi remplir un `tools.sync`). */
  descriptors(): CapabilityDescriptor[] {
    return [...this.connectors.values()].map((c) => c.descriptor);
  }

  /** Appelle une capacité ; `CONNECTOR_NOT_FOUND` si aucun connecteur ne la porte. */
  async invoke(capabilityId: string, params: Record<string, unknown>): Promise<ActionResult> {
    const connector = this.connectors.get(capabilityId);
    if (!connector) return failure('CONNECTOR_NOT_FOUND', `Aucun connecteur pour « ${capabilityId} »`);
    return connector.invoke(params);
  }
}
