/**
 * Publication du catalogue (étape F2.6) : `tools.sync` (catalogue complet) à chaque session, puis
 * `tools.delta` (ajouts et retraits). Le catalogue est filtré par les droits de l'utilisateur :
 * l'agent ne voit que ce que l'utilisateur peut faire.
 */
import type { CapabilityDescriptor } from '@egen-civitas/esm-agent-protocol';
import { defineChannelModule, moduleEnvelope } from './modules.js';
import type { ChannelModule, ChannelPort } from './modules.js';
import { isAllowed } from './tool-registry.js';
import type { PrivilegeCheck, ToolRegistry } from './tool-registry.js';

export interface ToolCatalogOptions {
  registry: ToolRegistry;
  hasPrivileges?: PrivilegeCheck;
  /** Prévient quand les droits de l'utilisateur changent ; renvoie le désabonnement. */
  subscribePrivileges?: (listener: () => void) => () => void;
  onError?: (message: string) => void;
}

export function createToolCatalog(options: ToolCatalogOptions): ChannelModule {
  const { registry, hasPrivileges, subscribePrivileges, onError } = options;

  return defineChannelModule({
    name: 'tool-catalog',
    attach(channel: ChannelPort) {
      let revision = 0;
      /** Ce que le serveur connaît (identifiant vers descripteur sérialisé) ; absent avant `tools.sync`. */
      let published: Map<string, string> | undefined;
      let scheduled = false;
      let attached = true;

      const visible = (): CapabilityDescriptor[] => registry.list().filter((d) => isAllowed(d, hasPrivileges));
      const snapshot = (list: CapabilityDescriptor[]) => new Map(list.map((d) => [d.id, JSON.stringify(d)]));

      function send(type: 'tools.sync' | 'tools.delta', payload: object): boolean {
        try {
          channel.send(moduleEnvelope(type, payload));
          return true;
        } catch (error) {
          published = undefined; // le prochain envoi repartira d'un catalogue complet
          onError?.(`${type} non envoyé : ${error instanceof Error ? error.message : 'erreur'}`);
          return false;
        }
      }

      function sync(): void {
        const capabilities = visible();
        if (send('tools.sync', { revision: ++revision, capabilities })) published = snapshot(capabilities);
      }

      function update(): void {
        scheduled = false;
        if (!attached || !channel.ready) return;
        if (!published) return sync();
        const capabilities = visible();
        const next = snapshot(capabilities);
        const upsert = capabilities.filter((d) => published?.get(d.id) !== next.get(d.id));
        const removed = [...published.keys()].filter((id) => !next.has(id));
        if (!upsert.length && !removed.length) return;
        if (send('tools.delta', { revision: ++revision, upsert, removed })) published = next;
      }

      // Plusieurs changements dans le même tour ne donnent qu'un seul envoi.
      const schedule = (): void => {
        if (scheduled) return;
        scheduled = true;
        queueMicrotask(update);
      };

      const detachers = [
        channel.onSession(sync),
        channel.onStateChange(({ state }) => {
          if (state !== 'open') published = undefined;
          // Sans négociation de session, le canal est prêt dès l'ouverture.
          else if (channel.ready) sync();
        }),
        registry.onChange(schedule),
        ...(subscribePrivileges ? [subscribePrivileges(schedule)] : []),
      ];
      if (channel.ready) sync();

      return () => {
        attached = false;
        for (const detach of detachers) detach();
      };
    },
  });
}
