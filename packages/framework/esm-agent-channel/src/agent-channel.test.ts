import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Envelope } from '@egen-civitas/esm-agent-protocol';
import { AgentChannel, ChannelError } from './agent-channel.js';
import type {
  AgentChannelOptions,
  ChannelErrorCode,
  ChannelStateChange,
  WebSocketConstructorLike,
  WebSocketLike,
} from './agent-channel.js';

/* ───────── Faux socket en mémoire : aucun réseau, aucune minuterie propre ───────── */

class FakeSocket implements WebSocketLike {
  static instances: FakeSocket[] = [];
  /** `true` : `close()` est acquitté tout de suite (comme un serveur qui répond). */
  static ackClose = true;

  onopen: WebSocketLike['onopen'] = null;
  onmessage: WebSocketLike['onmessage'] = null;
  onclose: WebSocketLike['onclose'] = null;
  onerror: WebSocketLike['onerror'] = null;
  sent: string[] = [];
  closeCall: { code?: number; reason?: string } | undefined;
  throwOnSend = false;
  throwOnClose = false;

  constructor(readonly url: string) {
    FakeSocket.instances.push(this);
  }

  send(data: string): void {
    if (this.throwOnSend) throw new Error('socket fermé');
    this.sent.push(data);
  }

  close(code?: number, reason?: string): void {
    if (this.throwOnClose) throw new Error('déjà fermé');
    this.closeCall = { code, reason };
    if (FakeSocket.ackClose) queueMicrotask(() => this.onclose?.({ code: code ?? 1005, reason: reason ?? '' }));
  }

  /* gestes du « serveur » */
  open(): void {
    this.onopen?.({});
  }
  receive(data: unknown): void {
    this.onmessage?.({ data });
  }
  serverClose(code = 1006, reason = ''): void {
    this.onclose?.({ code, reason });
  }
  fail(): void {
    this.onerror?.({});
    this.serverClose(1006);
  }
}

const Ctor = FakeSocket as unknown as WebSocketConstructorLike;
const last = (): FakeSocket => FakeSocket.instances[FakeSocket.instances.length - 1];

const envelope = (type: string, payload: unknown = {}, over: Partial<Envelope<unknown>> = {}): Envelope<unknown> => ({
  v: 1,
  id: 'm-1',
  type,
  ts: 1,
  payload,
  ...over,
});

function make(options: Partial<AgentChannelOptions> = {}) {
  const channel = new AgentChannel({
    url: 'ws://test/agent',
    WebSocket: Ctor,
    random: () => 0.5,
    reconnect: { jitter: 0 },
    heartbeat: false,
    ...options,
  });
  const states: ChannelStateChange[] = [];
  const errors: ChannelErrorCode[] = [];
  const messages: Array<Envelope<unknown>> = [];
  channel.onStateChange((c) => states.push(c));
  channel.onError((e) => errors.push(e.code));
  channel.onMessage((m) => messages.push(m));
  return { channel, states, errors, messages };
}

/** Ouvre le canal et fait « répondre » le serveur. */
async function openChannel(channel: AgentChannel): Promise<FakeSocket> {
  const opened = channel.open();
  await vi.advanceTimersByTimeAsync(0);
  const socket = last();
  socket.open();
  await opened;
  return socket;
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.instances = [];
  FakeSocket.ackClose = true;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/* ───────── Ouverture et états ───────── */

describe('ouverture et machine à états', () => {
  it('commence à l’état idle, sans tentative', () => {
    const { channel } = make();
    expect(channel.state).toBe('idle');
    expect(channel.attempts).toBe(0);
    expect(FakeSocket.instances).toHaveLength(0);
  });

  it('idle → connecting → open, avec l’adresse demandée', async () => {
    const { channel, states } = make();
    await openChannel(channel);
    expect(last().url).toBe('ws://test/agent');
    expect(states.map((s) => [s.previous, s.state])).toEqual([
      ['idle', 'connecting'],
      ['connecting', 'open'],
    ]);
    expect(channel.state).toBe('open');
  });

  it('open() sur un canal ouvert est immédiat ; pendant la connexion, il partage la même tentative', async () => {
    const { channel } = make();
    const first = channel.open();
    const second = channel.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeSocket.instances).toHaveLength(1);
    last().open();
    await Promise.all([first, second]);
    await expect(channel.open()).resolves.toBeUndefined();
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it('l’adresse peut être une fonction, rappelée à chaque connexion (ticket à usage unique)', async () => {
    let n = 0;
    const { channel } = make({ url: async () => `ws://test/agent?ticket=${++n}` });
    await openChannel(channel);
    expect(last().url).toBe('ws://test/agent?ticket=1');
    last().serverClose(1006);
    await vi.advanceTimersByTimeAsync(500);
    expect(last().url).toBe('ws://test/agent?ticket=2');
  });

  it('une fonction d’adresse qui échoue est une tentative ratée, suivie d’une nouvelle', async () => {
    let fail = true;
    const { channel, errors } = make({
      url: () => {
        if (fail) throw new Error('ticket refusé');
        return 'ws://test/agent';
      },
    });
    void channel.open().catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    expect(errors).toEqual(['CONNECT_FAILED']);
    expect(FakeSocket.instances).toHaveLength(0);
    fail = false;
    await vi.advanceTimersByTimeAsync(500);
    expect(FakeSocket.instances).toHaveLength(1);
    await channel.close();
  });

  it('un constructeur WebSocket qui lève (adresse invalide) est une tentative ratée', async () => {
    const Throwing = class {
      constructor() {
        throw new SyntaxError('adresse invalide');
      }
    } as unknown as WebSocketConstructorLike;
    const { channel, errors } = make({ WebSocket: Throwing, reconnect: { jitter: 0, maxAttempts: 1 } });
    await expect(Promise.all([channel.open(), vi.advanceTimersByTimeAsync(1000)])).rejects.toThrow('max-attempts');
    expect(errors).toEqual(['CONNECT_FAILED', 'CONNECT_FAILED']);
  });

  it('sans constructeur WebSocket disponible, l’erreur est explicite', async () => {
    vi.stubGlobal('WebSocket', undefined);
    const { channel } = make({ WebSocket: undefined, reconnect: false });
    const errors: string[] = [];
    channel.onError((e) => errors.push(e.message));
    await expect(Promise.all([channel.open(), vi.advanceTimersByTimeAsync(0)])).rejects.toThrow('reconnect-disabled');
    expect(errors).toEqual(['Aucun constructeur WebSocket disponible']);
  });

  it('utilise WebSocket du navigateur quand aucun constructeur n’est injecté', async () => {
    vi.stubGlobal('WebSocket', Ctor);
    const { channel } = make({ WebSocket: undefined });
    await openChannel(channel);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it('un abonné qui se désabonne ne reçoit plus rien', async () => {
    const { channel } = make();
    const seen: string[] = [];
    const off = channel.onStateChange((c) => seen.push(c.state));
    off();
    await openChannel(channel);
    expect(seen).toEqual([]);
  });
});

/* ───────── Reconnexion ───────── */

describe('reconnexion', () => {
  it('après une coupure : connecting (tentative 1, délai 500 ms), puis une nouvelle connexion, puis open', async () => {
    const { channel, states } = make();
    const first = await openChannel(channel);
    first.serverClose(1006);
    expect(channel.state).toBe('connecting');
    expect(states.at(-1)).toMatchObject({
      state: 'connecting',
      previous: 'open',
      attempt: 1,
      delayMs: 500,
      code: 1006,
    });

    await vi.advanceTimersByTimeAsync(499);
    expect(FakeSocket.instances).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeSocket.instances).toHaveLength(2);
    last().open();
    expect(channel.state).toBe('open');
    await channel.close();
  });

  it('le délai double à chaque échec, jusqu’au plafond', async () => {
    const { channel, states } = make({
      reconnect: { initialDelayMs: 1000, maxDelayMs: 5000, jitter: 0, maxAttempts: 10 },
    });
    await openChannel(channel);
    last().serverClose(1006);
    for (let i = 0; i < 5; i++) {
      await vi.advanceTimersByTimeAsync(5000);
      last().fail(); // la reconnexion échoue elle aussi
    }
    const delays = states.filter((s) => s.delayMs !== undefined).map((s) => s.delayMs);
    expect(delays).toEqual([1000, 2000, 4000, 5000, 5000, 5000]);
    await channel.close();
  });

  it('le facteur multiplicatif se règle', async () => {
    const { channel, states } = make({ reconnect: { initialDelayMs: 100, factor: 3, maxDelayMs: 100_000, jitter: 0 } });
    await openChannel(channel);
    last().serverClose(1006);
    await vi.advanceTimersByTimeAsync(100);
    last().fail();
    await vi.advanceTimersByTimeAsync(300);
    last().fail();
    expect(states.filter((s) => s.delayMs !== undefined).map((s) => s.delayMs)).toEqual([100, 300, 900]);
    await channel.close();
  });

  it('le jitter retire une part aléatoire du délai : entre (1 − jitter) et 1 de sa valeur', async () => {
    for (const [random, expected] of [
      [0, 250],
      [0.5, 375],
      [0.999, 500],
    ] as const) {
      FakeSocket.instances = [];
      const { channel, states } = make({ random: () => random, reconnect: { initialDelayMs: 500, jitter: 0.5 } });
      await openChannel(channel);
      last().serverClose(1006);
      expect(states.at(-1)?.delayMs, `random=${random}`).toBe(expected);
      await channel.close();
    }
  });

  it('abandonne après maxAttempts : état closed (max-attempts), plus aucune minuterie', async () => {
    const { channel, states } = make({
      reconnect: { initialDelayMs: 100, maxDelayMs: 100, jitter: 0, maxAttempts: 3 },
    });
    await openChannel(channel);
    last().serverClose(1006);
    for (let i = 0; i < 3; i++) {
      await vi.advanceTimersByTimeAsync(100);
      last().fail();
    }
    expect(channel.state).toBe('closed');
    expect(states.at(-1)).toMatchObject({ state: 'closed', reason: 'max-attempts' });
    expect(FakeSocket.instances).toHaveLength(4); // la connexion initiale + 3 tentatives
    expect(vi.getTimerCount()).toBe(0);
  });

  it('open() rejette quand toutes les tentatives de première ouverture échouent', async () => {
    const { channel } = make({ reconnect: { initialDelayMs: 50, maxDelayMs: 50, jitter: 0, maxAttempts: 2 } });
    const opened = channel.open();
    const rejection = expect(opened).rejects.toThrow('max-attempts');
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 3; i++) {
      last().fail();
      await vi.advanceTimersByTimeAsync(50);
    }
    await rejection;
  });

  it('maxAttempts: Infinity ne s’épuise jamais', async () => {
    const { channel } = make({ reconnect: { initialDelayMs: 10, maxDelayMs: 10, jitter: 0, maxAttempts: Infinity } });
    await openChannel(channel);
    last().serverClose(1006);
    for (let i = 0; i < 50; i++) {
      await vi.advanceTimersByTimeAsync(10);
      last().fail();
    }
    expect(channel.state).toBe('connecting');
    await channel.close();
  });

  it('une connexion stable remet le compteur à zéro : la panne suivante repart du délai initial', async () => {
    const { channel, states } = make({ reconnect: { initialDelayMs: 500, jitter: 0, stableAfterMs: 10_000 } });
    await openChannel(channel);
    last().serverClose(1006);
    await vi.advanceTimersByTimeAsync(500);
    last().fail();
    await vi.advanceTimersByTimeAsync(1000);
    last().open();
    expect(channel.attempts).toBe(2);
    await vi.advanceTimersByTimeAsync(10_000); // la connexion tient : elle est stable
    expect(channel.attempts).toBe(0);
    last().serverClose(1006);
    expect(states.at(-1)).toMatchObject({ attempt: 1, delayMs: 500 });
    await channel.close();
  });

  it('un serveur qui accepte puis coupe aussitôt ne remet PAS le recul à zéro (anti-boucle)', async () => {
    const { channel, states } = make({
      reconnect: { initialDelayMs: 100, maxDelayMs: 10_000, jitter: 0, stableAfterMs: 10_000 },
    });
    await openChannel(channel);
    last().serverClose(1006);
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(10_000);
      last().open(); // accepte...
      await vi.advanceTimersByTimeAsync(50);
      last().serverClose(1006); // ...et coupe avant d'être stable
    }
    expect(states.filter((s) => s.delayMs !== undefined).map((s) => s.delayMs)).toEqual([100, 200, 400, 800, 1600]);
    await channel.close();
  });

  it('ne reconnecte pas après le code 1008 (violation de politique : refus d’accès)', async () => {
    const { channel, states } = make();
    const socket = await openChannel(channel);
    socket.serverClose(1008, 'accès refusé');
    expect(channel.state).toBe('closed');
    expect(states.at(-1)).toMatchObject({ state: 'closed', reason: 'no-reconnect-code', code: 1008 });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it('la liste des codes sans reconnexion se règle', async () => {
    const { channel } = make({ reconnect: { jitter: 0, noReconnectCodes: [4401] } });
    const socket = await openChannel(channel);
    socket.serverClose(1008); // n'est plus dans la liste : on reconnecte
    expect(channel.state).toBe('connecting');
    await vi.advanceTimersByTimeAsync(500);
    last().open();
    last().serverClose(4401);
    expect(channel.state).toBe('closed');
  });

  it('reconnect: false → closed (reconnect-disabled) à la première coupure', async () => {
    const { channel, states } = make({ reconnect: false });
    const socket = await openChannel(channel);
    socket.serverClose(1006);
    expect(states.at(-1)).toMatchObject({ state: 'closed', reason: 'reconnect-disabled' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('une connexion qui ne s’ouvre pas dans le délai est abandonnée, comptée comme un échec, puis retentée', async () => {
    const { channel, errors, states } = make({ connectTimeoutMs: 3000, reconnect: { initialDelayMs: 500, jitter: 0 } });
    void channel.open().catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    const stuck = last();
    await vi.advanceTimersByTimeAsync(2999);
    expect(channel.state).toBe('connecting');
    await vi.advanceTimersByTimeAsync(1);
    expect(errors).toEqual(['CONNECT_FAILED']);
    expect(stuck.closeCall).toBeDefined();
    expect(states.at(-1)).toMatchObject({ state: 'connecting', attempt: 1, delayMs: 500 });
    await vi.advanceTimersByTimeAsync(500);
    expect(FakeSocket.instances).toHaveLength(2);
    await channel.close();
  });

  it('une erreur de socket pendant la connexion est signalée une fois, puis la reconnexion suit', async () => {
    const { channel, errors } = make();
    void channel.open().catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    last().fail();
    expect(errors).toEqual(['CONNECT_FAILED']);
    expect(channel.state).toBe('connecting');
    await channel.close();
  });

  it('une erreur de socket sur un canal ouvert n’est pas une erreur de connexion (la coupure suit)', async () => {
    const { channel, errors } = make();
    const socket = await openChannel(channel);
    socket.onerror?.({});
    expect(errors).toEqual([]);
    expect(channel.state).toBe('open');
    await channel.close();
  });

  it('ignore les événements d’un ancien socket après la reconnexion', async () => {
    const { channel, messages } = make();
    const old = await openChannel(channel);
    old.serverClose(1006);
    await vi.advanceTimersByTimeAsync(500);
    const fresh = last();
    fresh.open();
    old.onmessage?.({ data: JSON.stringify(envelope('tool.cancel', { callId: 'x' })) });
    old.onclose?.({ code: 1006, reason: '' });
    old.onopen?.({});
    expect(messages).toHaveLength(0);
    expect(channel.state).toBe('open');
    expect(FakeSocket.instances).toHaveLength(2);
    await channel.close();
  });

  it('un second événement close du même socket ne programme pas une seconde reconnexion', async () => {
    const { channel } = make();
    const socket = await openChannel(channel);
    const onclose = socket.onclose;
    socket.serverClose(1006);
    onclose?.({ code: 1006, reason: '' }); // doublon, que certaines implémentations émettent
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(FakeSocket.instances).toHaveLength(2);
    expect(channel.attempts).toBe(1);
    await channel.close();
  });
});

describe('courses et anciens sockets', () => {
  it('close() pendant le calcul de l’adresse : aucun socket n’est créé, open() est rejeté', async () => {
    let resolveUrl: (url: string) => void = () => undefined;
    const { channel } = make({ url: () => new Promise<string>((resolve) => (resolveUrl = resolve)) });
    const opened = channel.open();
    const rejection = expect(opened).rejects.toThrow('closed-by-client');
    await vi.advanceTimersByTimeAsync(0);
    await channel.close();
    resolveUrl('ws://test/agent'); // l'adresse arrive trop tard
    await vi.advanceTimersByTimeAsync(0);
    await rejection;
    expect(FakeSocket.instances).toHaveLength(0);
    expect(channel.state).toBe('closed');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('une adresse qui échoue APRÈS la fermeture est ignorée : pas de tentative, pas d’erreur', async () => {
    let rejectUrl: (error: Error) => void = () => undefined;
    const { channel, errors } = make({ url: () => new Promise<string>((_resolve, reject) => (rejectUrl = reject)) });
    void channel.open().catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    await channel.close();
    rejectUrl(new Error('ticket refusé'));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(errors).toEqual([]);
    expect(FakeSocket.instances).toHaveLength(0);
  });

  it('un constructeur qui lève autre chose qu’une Error est signalé avec son texte', async () => {
    const Throwing = class {
      constructor() {
        throw 'adresse refusée'; // eslint-disable-line @typescript-eslint/only-throw-error
      }
    } as unknown as WebSocketConstructorLike;
    const { channel } = make({ WebSocket: Throwing, reconnect: false });
    const seen: string[] = [];
    channel.onError((e) => seen.push(e.message));
    await expect(Promise.all([channel.open(), vi.advanceTimersByTimeAsync(0)])).rejects.toThrow();
    expect(seen).toEqual(['adresse refusée']);
  });

  it('une fonction d’adresse qui lève autre chose qu’une Error est signalée avec son texte', async () => {
    const { channel } = make({
      url: () => {
        throw 'ticket refusé'; // eslint-disable-line @typescript-eslint/only-throw-error
      },
      reconnect: false,
    });
    const seen: string[] = [];
    channel.onError((e) => seen.push(e.message));
    await expect(Promise.all([channel.open(), vi.advanceTimersByTimeAsync(0)])).rejects.toThrow();
    expect(seen).toEqual(['ticket refusé']);
  });

  it('un ancien socket qui continue d’émettre (écouteurs conservés) est ignoré : ouverture, message, erreur, fermeture', async () => {
    const { channel, messages, errors } = make();
    const old = await openChannel(channel);
    const handlers = { onopen: old.onopen, onmessage: old.onmessage, onclose: old.onclose, onerror: old.onerror };
    old.serverClose(1006);
    await vi.advanceTimersByTimeAsync(500);
    last().open();
    handlers.onopen?.({});
    handlers.onmessage?.({ data: JSON.stringify(envelope('tool.cancel', { callId: 'x' })) });
    handlers.onerror?.({});
    handlers.onclose?.({ code: 1006, reason: '' });
    expect(messages).toHaveLength(0);
    expect(errors).toEqual([]);
    expect(channel.state).toBe('open');
    expect(channel.attempts).toBe(1);
    expect(FakeSocket.instances).toHaveLength(2);
    await channel.close();
  });

  it('une tentative qui expire alors qu’une autre connexion est déjà établie est ignorée', async () => {
    const { channel, errors } = make({ connectTimeoutMs: 3000 });
    void channel.open().catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    last().open(); // la connexion s'ouvre avant l'échéance
    await vi.advanceTimersByTimeAsync(10_000);
    expect(errors).toEqual([]);
    expect(channel.state).toBe('open');
    await channel.close();
  });

  it('des abonnés qui lèvent autre chose qu’une Error sont signalés avec leur texte', async () => {
    const { channel } = make();
    const seen: string[] = [];
    channel.onError((e) => seen.push(e.message));
    channel.onMessage(() => {
      throw 'message refusé'; // eslint-disable-line @typescript-eslint/only-throw-error
    });
    channel.onStateChange(() => {
      throw 'état refusé'; // eslint-disable-line @typescript-eslint/only-throw-error
    });
    const socket = await openChannel(channel);
    socket.receive(JSON.stringify(envelope('ping', {})));
    expect(seen).toContain('message refusé');
    expect(seen).toContain('état refusé');
    await channel.close();
  });
});

/* ───────── Battement ───────── */

describe('battement', () => {
  const heartbeat = { intervalMs: 1000, timeoutMs: 400 };
  const pings = (socket: FakeSocket): Array<Envelope<{ t: number }>> =>
    socket.sent.map((s) => JSON.parse(s)).filter((m) => m.type === 'ping');

  it('envoie un ping valide à chaque intervalle', async () => {
    const { channel } = make({ heartbeat });
    const socket = await openChannel(channel);
    await vi.advanceTimersByTimeAsync(999);
    expect(pings(socket)).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(pings(socket)).toHaveLength(1);
    const [ping] = pings(socket);
    expect(ping).toMatchObject({ v: 1, type: 'ping' });
    expect(ping.payload.t).toBe(ping.ts);
    expect(typeof ping.id).toBe('string');
    await channel.close();
  });

  it('un pong dans le délai garde la connexion ; le ping suivant part un intervalle après cette réponse', async () => {
    const { channel } = make({ heartbeat });
    const socket = await openChannel(channel);
    await vi.advanceTimersByTimeAsync(1000); // ping n°1 (t = 1000)
    await vi.advanceTimersByTimeAsync(200);
    socket.receive(JSON.stringify(envelope('pong', { t: 1 }))); // réponse à t = 1200
    await vi.advanceTimersByTimeAsync(999); // t = 2199
    expect(pings(socket)).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1); // t = 2200 : un intervalle après la réponse
    expect(pings(socket)).toHaveLength(2);
    expect(channel.state).toBe('open');
    await channel.close();
  });

  it('n’importe quel message reçu prouve que la connexion vit : il satisfait le ping en attente', async () => {
    const { channel, errors } = make({ heartbeat });
    const socket = await openChannel(channel);
    await vi.advanceTimersByTimeAsync(1000); // ping n°1 : sans réponse, la connexion serait jugée morte à t = 1400
    socket.receive(JSON.stringify(envelope('tool.cancel', { callId: 'c' })));
    await vi.advanceTimersByTimeAsync(500); // t = 1500 : le délai est dépassé, mais le ping est satisfait
    expect(channel.state).toBe('open');
    expect(errors).toEqual([]);
    expect(pings(socket)).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(500); // t = 2000 : le ping suivant part, un intervalle après le message
    expect(pings(socket)).toHaveLength(2);
    await channel.close();
  });

  it('sans réponse au ping : connexion jugée morte, fermée (code 4000), puis reconnexion', async () => {
    const { channel, errors, states } = make({ heartbeat, reconnect: { initialDelayMs: 500, jitter: 0 } });
    const socket = await openChannel(channel);
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(399);
    expect(channel.state).toBe('open');
    await vi.advanceTimersByTimeAsync(1);
    expect(errors).toEqual(['CONNECT_FAILED']);
    expect(socket.closeCall).toEqual({ code: 4000, reason: 'battement perdu' });
    expect(states.at(-1)).toMatchObject({ state: 'connecting', previous: 'open', attempt: 1, delayMs: 500 });
    await vi.advanceTimersByTimeAsync(500);
    expect(FakeSocket.instances).toHaveLength(2);
    await channel.close();
  });

  it('un ping impossible à envoyer coupe la connexion', async () => {
    const { channel } = make({ heartbeat });
    const socket = await openChannel(channel);
    socket.throwOnSend = true;
    await vi.advanceTimersByTimeAsync(1000);
    expect(channel.state).toBe('connecting');
    expect(socket.closeCall?.code).toBe(4000);
    await channel.close();
  });

  it('le pong n’est pas transmis aux abonnés', async () => {
    const { channel, messages } = make({ heartbeat });
    const socket = await openChannel(channel);
    socket.receive(JSON.stringify(envelope('pong', { t: 1 })));
    expect(messages).toHaveLength(0);
    await channel.close();
  });

  it('heartbeat: false n’envoie aucun ping', async () => {
    const { channel } = make({ heartbeat: false });
    const socket = await openChannel(channel);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(socket.sent).toHaveLength(0);
    await channel.close();
  });

  it('le battement s’arrête à la fermeture, sans minuterie résiduelle', async () => {
    const { channel } = make({ heartbeat });
    await openChannel(channel);
    await channel.close();
    expect(vi.getTimerCount()).toBe(0);
  });
});

/* ───────── Messages reçus ───────── */

describe('messages reçus', () => {
  it('remet les enveloppes valides aux abonnés, dans l’ordre', async () => {
    const { channel, messages } = make();
    const socket = await openChannel(channel);
    socket.receive(JSON.stringify(envelope('tool.cancel', { callId: 'a' }, { id: 'm-1' })));
    socket.receive(JSON.stringify(envelope('tool.cancel', { callId: 'b' }, { id: 'm-2' })));
    expect(messages.map((m) => m.id)).toEqual(['m-1', 'm-2']);
    await channel.close();
  });

  it('accepte un type de message inconnu (compatibilité ascendante)', async () => {
    const { channel, messages } = make();
    const socket = await openChannel(channel);
    socket.receive(JSON.stringify(envelope('futur.message', { x: 1 })));
    expect(messages).toHaveLength(1);
    await channel.close();
  });

  it('un abonné désabonné ne reçoit plus les messages', async () => {
    const { channel } = make();
    const seen: string[] = [];
    const off = channel.onMessage((m) => seen.push(m.id));
    const socket = await openChannel(channel);
    socket.receive(JSON.stringify(envelope('ping', {}, { id: 'a' })));
    off();
    socket.receive(JSON.stringify(envelope('ping', {}, { id: 'b' })));
    expect(seen).toEqual(['a']);
    await channel.close();
  });

  it('JSON invalide, enveloppe invalide et trame binaire : erreur, message écarté, canal toujours ouvert', async () => {
    const { channel, errors, messages } = make();
    const messagesOfError: string[] = [];
    channel.onError((e) => messagesOfError.push(e.message));
    const socket = await openChannel(channel);
    socket.receive('pas du json');
    socket.receive(JSON.stringify({ v: 1, type: 'ping', ts: 1, payload: {} }));
    socket.receive(new Uint8Array([1, 2, 3]));
    expect(errors).toEqual(['INVALID_MESSAGE', 'INVALID_MESSAGE', 'INVALID_MESSAGE']);
    expect(messagesOfError[0]).toBe('JSON invalide');
    expect(messagesOfError[1]).toContain('enveloppe.id');
    expect(messagesOfError[2]).toBe('Trame binaire non prise en charge');
    expect(messages).toHaveLength(0);
    expect(channel.state).toBe('open');
    await channel.close();
  });

  it('refuse un message trop gros : erreur, connexion coupée (1009), reconnexion, message jamais transmis', async () => {
    const { channel, errors, messages, states } = make({
      maxMessageBytes: 200,
      reconnect: { initialDelayMs: 500, jitter: 0 },
    });
    const socket = await openChannel(channel);
    socket.receive(JSON.stringify(envelope('conversation.delta', { text: 'x'.repeat(500) })));
    expect(errors).toEqual(['MESSAGE_TOO_LARGE']);
    expect(messages).toHaveLength(0);
    expect(socket.closeCall).toEqual({ code: 1009, reason: 'message trop gros' });
    expect(states.at(-1)).toMatchObject({ state: 'connecting', attempt: 1 });
    await channel.close();
  });

  it('la borne se mesure en OCTETS : un texte accentué plus court en caractères peut dépasser', async () => {
    const { channel, errors, messages } = make({ maxMessageBytes: 150 });
    const socket = await openChannel(channel);
    const accented = JSON.stringify(envelope('conversation.delta', { text: 'é'.repeat(60) })); // ~ 120 caractères, ~ 180 octets
    expect(accented.length).toBeLessThan(150);
    socket.receive(accented);
    expect(errors).toEqual(['MESSAGE_TOO_LARGE']);
    expect(messages).toHaveLength(0);
    await channel.close();
  });

  it('un message pile à la borne passe', async () => {
    const { channel, messages } = make({ maxMessageBytes: 4096 });
    const socket = await openChannel(channel);
    const text = JSON.stringify(envelope('conversation.delta', { text: 'a' }));
    socket.receive(text);
    expect(messages).toHaveLength(1);
    await channel.close();
  });

  it('un abonné qui lève une exception ne bloque ni les autres abonnés ni le canal', async () => {
    const { channel, errors, messages } = make();
    channel.onMessage(() => {
      throw new Error('bug dans un module');
    });
    const socket = await openChannel(channel);
    socket.receive(JSON.stringify(envelope('ping', {})));
    expect(errors).toEqual(['LISTENER_ERROR']);
    expect(messages).toHaveLength(1);
    expect(channel.state).toBe('open');
    await channel.close();
  });

  it('un abonné aux états qui lève une exception est signalé, sans casser le canal', async () => {
    const { channel, errors } = make();
    channel.onStateChange(() => {
      throw new Error('bug');
    });
    await openChannel(channel);
    expect(errors).toContain('LISTENER_ERROR');
    expect(channel.state).toBe('open');
    await channel.close();
  });

  it('un abonné aux erreurs qui lève une exception ne masque pas l’erreur d’origine', async () => {
    const { channel, errors } = make();
    channel.onError(() => {
      throw new Error('bug dans le gestionnaire d’erreurs');
    });
    const socket = await openChannel(channel);
    expect(() => socket.receive('pas du json')).not.toThrow();
    expect(errors).toEqual(['INVALID_MESSAGE']);
    await channel.close();
  });
});

/* ───────── Envoi ───────── */

describe('envoi', () => {
  it('envoie l’enveloppe en JSON sur le socket ouvert', async () => {
    const { channel } = make();
    const socket = await openChannel(channel);
    const message = envelope('tool.result', { callId: 'c', result: { ok: true, durationMs: 1 } });
    channel.send(message);
    expect(socket.sent).toEqual([JSON.stringify(message)]);
    await channel.close();
  });

  it.each(['idle', 'connecting', 'closed'] as const)(
    'refuse d’envoyer à l’état %s (NOT_OPEN), sans file d’attente',
    async (state) => {
      const { channel } = make();
      if (state === 'connecting') void channel.open().catch(() => undefined);
      if (state === 'closed') await channel.close();
      expect(channel.state).toBe(state);
      expect(() => channel.send(envelope('ping'))).toThrow(ChannelError);
      try {
        channel.send(envelope('ping'));
      } catch (error) {
        expect((error as ChannelError).code).toBe('NOT_OPEN');
      }
      if (state === 'connecting') {
        await vi.advanceTimersByTimeAsync(0);
        last().open();
        expect(last().sent).toEqual([]); // rien n'a été mis en file pour plus tard
        await channel.close();
      }
    },
  );

  it('refuse d’envoyer pendant la fermeture', async () => {
    FakeSocket.ackClose = false;
    const { channel } = make();
    await openChannel(channel);
    void channel.close();
    expect(channel.state).toBe('closing');
    expect(() => channel.send(envelope('ping'))).toThrow('closing');
  });

  it('refuse une enveloppe invalide (INVALID_MESSAGE), sans rien envoyer', async () => {
    const { channel } = make();
    const socket = await openChannel(channel);
    expect(() => channel.send({ v: 1, type: 'ping' } as unknown as Envelope<unknown>)).toThrow(ChannelError);
    try {
      channel.send({ v: 1, type: 'ping' } as unknown as Envelope<unknown>);
    } catch (error) {
      expect((error as ChannelError).code).toBe('INVALID_MESSAGE');
    }
    expect(socket.sent).toEqual([]);
    await channel.close();
  });

  it('refuse un message trop gros, mesuré en octets (MESSAGE_TOO_LARGE), sans rien envoyer', async () => {
    const { channel } = make({ maxMessageBytes: 300 });
    const socket = await openChannel(channel);
    for (const text of ['x'.repeat(1000), 'é'.repeat(200)]) {
      try {
        channel.send(envelope('conversation.message', { text }));
        expect.unreachable();
      } catch (error) {
        expect((error as ChannelError).code).toBe('MESSAGE_TOO_LARGE');
      }
    }
    expect(socket.sent).toEqual([]);
    await channel.close();
  });
});

/* ───────── Fermeture ───────── */

describe('fermeture', () => {
  it('close() : closing, puis closed après l’acquittement ; aucune reconnexion ; plus de minuterie', async () => {
    const { channel, states } = make({ heartbeat: { intervalMs: 1000, timeoutMs: 400 } });
    const socket = await openChannel(channel);
    const closing = channel.close(1000, 'au revoir');
    expect(channel.state).toBe('closing');
    expect(socket.closeCall).toEqual({ code: 1000, reason: 'au revoir' });
    await closing;
    expect(channel.state).toBe('closed');
    expect(states.at(-1)).toMatchObject({ state: 'closed', previous: 'closing', reason: 'closed-by-client' });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('close() par défaut : code 1000', async () => {
    const { channel } = make();
    const socket = await openChannel(channel);
    await channel.close();
    expect(socket.closeCall?.code).toBe(1000);
  });

  it('si le serveur ne répond pas à la fermeture, le canal passe à closed au bout de closeTimeoutMs', async () => {
    FakeSocket.ackClose = false;
    const { channel } = make({ closeTimeoutMs: 2000 });
    await openChannel(channel);
    const closing = channel.close();
    await vi.advanceTimersByTimeAsync(1999);
    expect(channel.state).toBe('closing');
    await vi.advanceTimersByTimeAsync(1);
    await closing;
    expect(channel.state).toBe('closed');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('un socket qui lève à la fermeture ne bloque pas le canal', async () => {
    const { channel } = make();
    const socket = await openChannel(channel);
    socket.throwOnClose = true;
    await channel.close();
    expect(channel.state).toBe('closed');
  });

  it('close() pendant l’attente d’une nouvelle tentative : closed tout de suite, aucune nouvelle connexion', async () => {
    const { channel } = make();
    const socket = await openChannel(channel);
    socket.serverClose(1006);
    expect(channel.state).toBe('connecting');
    await channel.close();
    expect(channel.state).toBe('closed');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('close() pendant la connexion : le socket est fermé, open() est rejeté', async () => {
    const { channel } = make();
    const opened = channel.open();
    const rejection = expect(opened).rejects.toThrow('closed-by-client');
    await vi.advanceTimersByTimeAsync(0);
    const socket = last();
    await channel.close();
    await rejection;
    expect(socket.closeCall).toBeDefined();
    expect(channel.state).toBe('closed');
  });

  it('close() depuis idle, puis close() répété : sans effet', async () => {
    const { channel, states } = make();
    await channel.close();
    await channel.close();
    expect(channel.state).toBe('closed');
    expect(states).toHaveLength(1);
    expect(states[0]).toMatchObject({ previous: 'idle', state: 'closed', reason: 'closed-by-client' });
  });

  it('close() répété pendant la fermeture partage la même fermeture', async () => {
    const { channel } = make();
    await openChannel(channel);
    const a = channel.close();
    const b = channel.close();
    await Promise.all([a, b]);
    expect(channel.state).toBe('closed');
  });

  it('open() pendant la fermeture est refusé ; après closed, open() repart de zéro', async () => {
    FakeSocket.ackClose = false;
    const { channel } = make({ closeTimeoutMs: 100 });
    await openChannel(channel);
    const closing = channel.close();
    await expect(channel.open()).rejects.toThrow('fermeture');
    await vi.advanceTimersByTimeAsync(100);
    await closing;

    FakeSocket.ackClose = true;
    const second = channel.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeSocket.instances).toHaveLength(2);
    expect(channel.attempts).toBe(0);
    last().open();
    await second;
    expect(channel.state).toBe('open');
    await channel.close();
  });

  it('une fermeture voulue pendant un battement en attente ne laisse aucune minuterie', async () => {
    const { channel } = make({ heartbeat: { intervalMs: 1000, timeoutMs: 400 } });
    await openChannel(channel);
    await vi.advanceTimersByTimeAsync(1000); // ping parti, attente du pong
    await channel.close();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('un message reçu pendant la fermeture et jugé trop gros ne relance pas de connexion', async () => {
    FakeSocket.ackClose = false;
    const { channel } = make({ maxMessageBytes: 200 });
    const socket = await openChannel(channel);
    const onmessage = socket.onmessage;
    void channel.close();
    onmessage?.({ data: JSON.stringify(envelope('conversation.delta', { text: 'x'.repeat(500) })) });
    expect(channel.state).toBe('closed');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.instances).toHaveLength(1);
  });
});

/* ───────── Configuration ───────── */

describe('configuration', () => {
  const bad = (options: Partial<AgentChannelOptions>) => () =>
    new AgentChannel({ url: 'ws://x', WebSocket: Ctor, ...options });

  it.each([
    ['maxMessageBytes nul', { maxMessageBytes: 0 }, 'maxMessageBytes'],
    ['connectTimeoutMs négatif', { connectTimeoutMs: -1 }, 'connectTimeoutMs'],
    ['closeTimeoutMs infini', { closeTimeoutMs: Infinity }, 'closeTimeoutMs'],
    ['initialDelayMs nul', { reconnect: { initialDelayMs: 0 } }, 'reconnect.initialDelayMs'],
    ['maxDelayMs nul', { reconnect: { maxDelayMs: 0 } }, 'reconnect.maxDelayMs'],
    ['facteur nul', { reconnect: { factor: 0 } }, 'reconnect.factor'],
    ['maxAttempts NaN', { reconnect: { maxAttempts: Number.NaN } }, 'reconnect.maxAttempts'],
    ['stableAfterMs nul', { reconnect: { stableAfterMs: 0 } }, 'reconnect.stableAfterMs'],
    ['jitter supérieur à 1', { reconnect: { jitter: 1.5 } }, 'reconnect.jitter'],
    ['jitter négatif', { reconnect: { jitter: -0.1 } }, 'reconnect.jitter'],
    [
      'délai initial supérieur au plafond',
      { reconnect: { initialDelayMs: 5000, maxDelayMs: 1000 } },
      'ne peut pas dépasser maxDelayMs',
    ],
    ['intervalle de battement nul', { heartbeat: { intervalMs: 0 } }, 'heartbeat.intervalMs'],
    ['délai de battement nul', { heartbeat: { timeoutMs: 0 } }, 'heartbeat.timeoutMs'],
  ] as const)('refuse : %s', (_label, options, expected) => {
    expect(bad(options as Partial<AgentChannelOptions>)).toThrow(RangeError);
    expect(bad(options as Partial<AgentChannelOptions>)).toThrow(expected);
  });

  it('les valeurs par défaut sont acceptées, avec ou sans options', () => {
    expect(() => new AgentChannel({ url: 'ws://x' })).not.toThrow();
    expect(
      () => new AgentChannel({ url: 'ws://x', reconnect: { maxAttempts: Infinity }, heartbeat: false }),
    ).not.toThrow();
  });

  it('utilise Math.random pour le jitter quand aucun hasard n’est injecté', async () => {
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0);
    const channel = new AgentChannel({
      url: 'ws://x',
      WebSocket: Ctor,
      heartbeat: false,
      reconnect: { initialDelayMs: 1000, jitter: 0.5 },
    });
    const states: ChannelStateChange[] = [];
    channel.onStateChange((c) => states.push(c));
    await openChannel(channel);
    last().serverClose(1006);
    expect(states.at(-1)?.delayMs).toBe(500);
    await channel.close();
    spy.mockRestore();
  });
});
