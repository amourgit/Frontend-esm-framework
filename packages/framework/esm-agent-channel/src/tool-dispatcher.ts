/**
 * Répartiteur d'outils (étape F2.5) : reçoit `tool.call`, fait vérifier l'ordre (F2.4), trouve
 * l'outil, applique le délai maximal, renvoie `tool.result` et gère `tool.cancel`.
 *
 * Aucun ordre refusé n'atteint un outil. L'annulation est un signal : un ordre pas encore commencé
 * ne démarre pas et reste sans réponse ; si l'outil a tout de même abouti, son résultat est envoyé,
 * car le backend doit savoir ce qui a réellement été fait.
 */
import { ERROR_CODES } from '@egen-civitas/esm-agent-protocol';
import type { ActionResult, Envelope, ErrorCode } from '@egen-civitas/esm-agent-protocol';
import { defineChannelModule, moduleEnvelope } from './modules.js';
import type { ChannelModule, ChannelPort } from './modules.js';
import type { ToolCallVerifier } from './tool-call-verifier.js';
import { isAllowed } from './tool-registry.js';
import type { PrivilegeCheck, ToolRegistry } from './tool-registry.js';

export interface ToolSecurityEvent {
  type: 'security.unsigned_call';
  callId?: string;
  reason: string;
  /** Faux en mode `warn` : l'ordre a été accepté malgré l'absence de signature. */
  refused: boolean;
}

export interface ToolDispatcherOptions {
  registry: ToolRegistry;
  verifier: ToolCallVerifier;
  hasPrivileges?: PrivilegeCheck;
  onSecurityEvent?: (event: ToolSecurityEvent) => void;
  onError?: (message: string) => void;
  /** Nombre d'identifiants d'ordre mémorisés contre la double exécution. Par défaut 1 000. */
  maxRememberedCalls?: number;
}

function failed(code: ErrorCode, message: string, durationMs = 0): ActionResult {
  return { ok: false, error: { code, message, retryable: ERROR_CODES[code].retryable === 'yes' }, durationMs };
}

export function createToolDispatcher(options: ToolDispatcherOptions): ChannelModule {
  const { registry, verifier, hasPrivileges, onSecurityEvent, onError } = options;
  const maxRemembered = options.maxRememberedCalls ?? 1_000;

  return defineChannelModule({
    name: 'tool-dispatcher',
    attach(channel: ChannelPort) {
      const pending = new Map<string, AbortController>();
      const done = new Set<string>();
      let attached = true;

      function reply(callId: string, result: ActionResult, replyTo: string, sessionId: string | undefined): void {
        if (!attached) return;
        if (channel.currentSession?.sessionId !== sessionId) {
          onError?.(`résultat de ${callId} non envoyé : la session a changé`);
          return;
        }
        try {
          channel.send(moduleEnvelope('tool.result', { callId, result }, replyTo));
        } catch (error) {
          onError?.(`résultat de ${callId} non envoyé : ${error instanceof Error ? error.message : 'erreur'}`);
        }
      }

      async function handle(message: Envelope<unknown>): Promise<void> {
        const sessionId = channel.currentSession?.sessionId;
        const rawId = (message.payload as { callId?: unknown } | undefined)?.callId;
        const controller = new AbortController();
        const tracked = typeof rawId === 'string' && !pending.has(rawId) ? rawId : undefined;
        if (tracked) pending.set(tracked, controller);
        try {
          const verdict = await verifier.verify(message, sessionId);
          if (verdict.ok === false) {
            const { callId, reason } = verdict;
            onSecurityEvent?.({ type: 'security.unsigned_call', callId, reason, refused: true });
            if (callId)
              reply(callId, failed('UNSIGNED_CALL', 'Ordre refusé : non signé ou invalide'), message.id, sessionId);
            return;
          }
          const { call } = verdict;
          const { callId, runId, actionId } = call;
          if (verdict.warning) {
            onSecurityEvent?.({ type: 'security.unsigned_call', callId, reason: verdict.warning, refused: false });
          }
          if (done.has(callId)) {
            onError?.(`ordre ${callId} reçu deux fois : non réexécuté`);
            return;
          }
          done.add(callId);
          if (done.size > maxRemembered) done.delete(done.values().next().value as string);
          if (controller.signal.aborted) return;

          const tool = registry.get(call.tool);
          if (!tool) {
            reply(callId, failed('CAPABILITY_UNKNOWN', `Outil inconnu : ${call.tool}`), message.id, sessionId);
            return;
          }
          if (!isAllowed(tool.descriptor, hasPrivileges)) {
            reply(callId, failed('PERMISSION_DENIED', 'Droits insuffisants'), message.id, sessionId);
            return;
          }

          // Le délai du descripteur est un maximum : un ordre peut le réduire, jamais l'allonger.
          const timeoutMs = Math.min(call.timeoutMs ?? tool.descriptor.timeoutMs, tool.descriptor.timeoutMs);
          const started = Date.now();
          let timer: ReturnType<typeof setTimeout> | undefined;
          let cancelled = false;
          controller.signal.addEventListener('abort', () => {
            cancelled = true;
          });
          const expired = new Promise<'expired'>((resolve) => {
            timer = setTimeout(() => resolve('expired'), timeoutMs);
          });
          const execution = new Promise<ActionResult>((resolve) =>
            resolve(tool.execute(call.arguments, { signal: controller.signal, callId, runId, actionId, timeoutMs })),
          );
          try {
            const outcome = await Promise.race([execution, expired]);
            if (outcome === 'expired') {
              const wasCancelled = cancelled;
              controller.abort();
              if (!wasCancelled) {
                reply(callId, failed('TIMEOUT', 'Délai dépassé', Date.now() - started), message.id, sessionId);
              }
              return;
            }
            reply(callId, outcome, message.id, sessionId);
          } catch {
            // Le détail d'une exception reste dans la page : il peut contenir des données de l'écran.
            if (!cancelled) {
              reply(
                callId,
                failed('VERIFICATION_FAILED', "L'outil a échoué", Date.now() - started),
                message.id,
                sessionId,
              );
            }
          } finally {
            clearTimeout(timer);
          }
        } finally {
          if (tracked) pending.delete(tracked);
        }
      }

      const unsubscribe = channel.onMessage((message) => {
        if (message.type === 'tool.call') {
          void handle(message).catch(() => onError?.('erreur du répartiteur'));
        } else if (message.type === 'tool.cancel') {
          const callId = (message.payload as { callId?: unknown } | undefined)?.callId;
          if (typeof callId === 'string') pending.get(callId)?.abort();
        }
      });

      return () => {
        unsubscribe();
        attached = false;
        for (const controller of pending.values()) controller.abort();
        pending.clear();
      };
    },
  });
}
