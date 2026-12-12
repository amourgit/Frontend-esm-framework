/** Actions fournies et contrôle des cibles de redirection. */
import { FORBIDDEN_KEYS } from './input.js';
import type { ActionHandler, FeedbackMessage, MatchingPolicy } from './types.js';

const requireText = (params: Record<string, unknown>, key: string): string => {
  const value = params[key];
  if (typeof value !== 'string' || !value.trim()) throw new Error(`paramètre « ${key} » obligatoire`);
  return value;
};

/** Chemin interne (`/…` ou `${egenSpaBase}…`), ou URL http(s) dont l'origine est explicitement autorisée. */
export function isSafeTarget(to: string, allowedOrigins: ReadonlyArray<string>): boolean {
  // Les caractères de contrôle et `\` sont réinterprétés par les navigateurs.
  if (!to || to.includes('\\') || [...to].some((c) => c.charCodeAt(0) < 32) || to !== to.trim()) return false;
  const internal = to.replace(/^\$\{egen(Spa)?Base\}/, '');
  if (internal !== to) return internal === '' || /^\/(?!\/)/.test(internal);
  if (to.startsWith('/')) return !to.startsWith('//');
  try {
    const url = new URL(to);
    return ['http:', 'https:'].includes(url.protocol) && allowedOrigins.includes(url.origin);
  } catch {
    return false;
  }
}

const feedback = (name: 'toast' | 'notify'): ActionHandler => ({
  name,
  requires: [name],
  prepare: (params) => {
    requireText(params, 'title');
    if (params.kind !== undefined && !['info', 'success', 'warning', 'error'].includes(params.kind as string)) {
      throw new Error('kind invalide');
    }
    return params;
  },
  run: (params: FeedbackMessage, context) => context.ports[name]!({ ...params }),
});

export function builtInActions(policy: MatchingPolicy): ActionHandler[] {
  return [
    {
      name: 'navigate',
      requires: ['navigate'],
      prepare: (params) => {
        if (!isSafeTarget(requireText(params, 'to'), policy.allowedOrigins ?? [])) {
          throw new Error(`cible de redirection refusée : ${String(params.to)}`);
        }
        return params;
      },
      run: (params: { to: string }, context) => context.ports.navigate!(params.to),
    },
    feedback('toast'),
    feedback('notify'),
    {
      name: 'store',
      requires: ['store'],
      prepare: (params) => {
        requireText(params, 'name');
        if (FORBIDDEN_KEYS.has(requireText(params, 'key'))) throw new Error('clé interdite');
        if (params.mode !== undefined && params.mode !== 'set' && params.mode !== 'append') {
          throw new Error('mode : « set » ou « append »');
        }
        return params;
      },
      run: (params: { name: string; key: string; value?: unknown; mode?: 'set' | 'append' }, context) => {
        const { runId, outcome, scope, category, matcherId, nodeId } = context;
        return context.ports.store!({
          name: params.name,
          key: params.key,
          mode: params.mode ?? 'set',
          // Par défaut on publie le verdict, jamais la donnée.
          value: params.value === undefined ? { runId, outcome, scope, category, matcherId, nodeId } : params.value,
        });
      },
    },
    {
      name: 'emit',
      requires: ['emit'],
      prepare: (params) => {
        requireText(params, 'event');
        return params;
      },
      run: (params: { event: string; detail?: unknown }, context) => {
        const { runId, outcome, scope, category, matcherId, nodeId } = context;
        return context.ports.emit!(params.event, {
          runId,
          outcome,
          scope,
          category,
          matcherId,
          nodeId,
          detail: params.detail,
        });
      },
    },
  ];
}
