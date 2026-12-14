/**
 * Modules du canal (étape F2.5) : étendre le canal **sans modifier son cœur**. Un module ne voit
 * que {@link ChannelPort} ; il s'abonne dans `attach` et renvoie de quoi se retirer.
 */
import type { AgentChannel } from './agent-channel.js';

/** Ce qu'un module peut faire du canal. */
export type ChannelPort = Pick<
  AgentChannel,
  'send' | 'onMessage' | 'onSession' | 'onStateChange' | 'currentSession' | 'ready' | 'hasCapability'
>;

export interface ChannelModule {
  /** Nom unique parmi les modules d'un même canal. */
  readonly name: string;
  attach(channel: ChannelPort): void | (() => void);
}

export function defineChannelModule<T extends ChannelModule>(module: T): T {
  if (!module.name) throw new RangeError('module : nom exigé');
  return module;
}

/**
 * Attache des modules et renvoie la fonction qui les retire tous (ordre inverse). Si l'un échoue,
 * ceux déjà attachés sont retirés avant de propager l'erreur.
 */
export function attachChannelModules(channel: ChannelPort, modules: readonly ChannelModule[]): () => void {
  const names = new Set(modules.map((m) => m.name));
  if (names.size !== modules.length) throw new RangeError('modules : deux modules portent le même nom');
  const detachers: Array<() => void> = [];
  const detachAll = (): void => {
    for (const detach of detachers.splice(0).reverse()) detach();
  };
  try {
    for (const module of modules) {
      const detach = module.attach(channel);
      if (detach) detachers.push(detach);
    }
  } catch (error) {
    detachAll();
    throw error;
  }
  return detachAll;
}

let moduleMessageSeq = 0;

/** Enveloppe émise par un module, avec un identifiant unique sur la page. */
export function moduleEnvelope<T>(type: string, payload: T, replyTo?: string) {
  return { v: 1, id: `mod-${++moduleMessageSeq}`, type, ts: Date.now(), payload, ...(replyTo ? { replyTo } : {}) };
}
