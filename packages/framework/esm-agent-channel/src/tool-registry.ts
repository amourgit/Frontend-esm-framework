/**
 * Registre des outils exécutables dans la page (étape F2.5). Le moteur d'interaction (phase F3) y
 * enregistre les siens ; le répartiteur les exécute, le publieur les annonce au serveur.
 */
import { validateCapabilityDescriptor } from '@egen-civitas/esm-agent-protocol';
import type { ActionResult, CapabilityDescriptor } from '@egen-civitas/esm-agent-protocol';

export interface ToolContext {
  /** Abandonné à l'annulation, à l'échéance ou au retrait du répartiteur. */
  signal: AbortSignal;
  callId: string;
  runId?: string;
  actionId?: string;
  timeoutMs: number;
}

export interface ToolDefinition {
  descriptor: CapabilityDescriptor;
  execute(args: Record<string, unknown>, context: ToolContext): ActionResult | Promise<ActionResult>;
}

export interface ToolRegistry {
  /** Renvoie la fonction de retrait. */
  register(tool: ToolDefinition): () => void;
  get(id: string): ToolDefinition | undefined;
  list(): CapabilityDescriptor[];
  onChange(listener: () => void): () => void;
}

export function createToolRegistry(): ToolRegistry {
  const tools = new Map<string, ToolDefinition>();
  const listeners = new Set<() => void>();
  const changed = (): void => {
    for (const listener of [...listeners]) listener();
  };
  return {
    register(tool) {
      const invalid = validateCapabilityDescriptor(tool.descriptor);
      if (invalid !== null) throw new RangeError(invalid);
      const { id, plane } = tool.descriptor;
      if (plane !== 'interface') throw new RangeError(`${id} : seuls les outils du plan interface vivent dans la page`);
      if (tools.has(id)) throw new RangeError(`${id} : outil déjà enregistré`);
      tools.set(id, tool);
      changed();
      return () => {
        if (tools.get(id) !== tool) return;
        tools.delete(id);
        changed();
      };
    },
    get: (id) => tools.get(id),
    list: () => [...tools.values()].map((t) => t.descriptor),
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Vrai si l'utilisateur courant possède ces droits. Fourni par l'application. */
export type PrivilegeCheck = (required: readonly string[]) => boolean;

/** Sans vérificateur, un outil qui exige des droits est tenu pour interdit. */
export function isAllowed(descriptor: CapabilityDescriptor, hasPrivileges?: PrivilegeCheck): boolean {
  const required = descriptor.requiredPrivileges;
  return !required?.length || hasPrivileges?.(required) === true;
}
