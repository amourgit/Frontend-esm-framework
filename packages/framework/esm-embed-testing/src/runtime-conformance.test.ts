import { describe, expect, it } from 'vitest';
import { EgenClient, connectToEgen } from '@egen-civitas/esm-embed-client';
import { EmbedError, validateCall } from '@egen-civitas/esm-embed-protocol';
import { createTestHost } from './test-host.js';
import { defineRuntimeConformance, type ConformanceRuntime } from './runtime-conformance.js';

/** Runtime 1 — embarqué : le vrai protocole contre l'hôte de test. */
const embedded: ConformanceRuntime = {
  name: 'embarqué (hôte de test)',
  async create(capabilities) {
    const sim = createTestHost({ approved: { navigation: {}, events: { publish: ['app.*'], subscribe: ['app.*'] }, notifications: {}, dialogs: {}, flags: {}, config: {}, telemetry: {}, lifecycle: {}, extensions: {} } as any });
    const client = await connectToEgen({ ...sim.connectOptions, capabilities });
    return { client, dispose: () => sim.destroy() };
  },
};

/**
 * Runtime 2 — FACTICE : trente lignes suffisent à brancher un nouveau runtime derrière `EgenClient` (`RpcLike`) ; il passe la même
 * conformité sans connaître ni Shell, ni iframe, ni SDK.
 */
const fake: ConformanceRuntime = {
  name: 'factice (en mémoire)',
  async create(capabilities) {
    let closed = false;
    const rpc = {
      get closed() {
        return closed;
      },
      async call(cap: string, method: string, args: unknown[] = []) {
        if (closed) throw new EmbedError('CLOSED', 'fermé');
        const invalid = validateCall(cap, method, args);
        if (invalid) throw new EmbedError('INVALID_ARGS', invalid);
        return undefined;
      },
      async subscribe() {
        return () => undefined;
      },
      close() {
        closed = true;
      },
    };
    const granted = capabilities.map((id) => ({ id, version: 1, config: {} }));
    const client = new EgenClient({ connected: false, moduleName: '@acme/fake', granted: granted as any, denied: [], rpc });
    return { client, dispose: () => undefined };
  },
};

defineRuntimeConformance(embedded, { describe, it, expect });
defineRuntimeConformance(fake, { describe, it, expect });
