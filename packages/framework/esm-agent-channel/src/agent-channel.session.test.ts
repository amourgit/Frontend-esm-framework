import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { validateSessionHello } from '@egen-civitas/esm-agent-protocol';
import type { Envelope } from '@egen-civitas/esm-agent-protocol';
import { AgentChannel } from './agent-channel.js';
import type { AgentChannelOptions, ChannelErrorCode, ChannelStateChange, SessionInfo } from './agent-channel.js';
import { Ctor, FakeSocket, envelope, last } from './__tests__/fake-socket.js';

const SESSION = { clientId: 'tab-1', capabilities: ['agent-runs.v1', 'voice.v1'], locale: 'fr-FR' };

function make(options: Partial<AgentChannelOptions> = {}) {
  const channel = new AgentChannel({
    url: 'ws://test/agent',
    WebSocket: Ctor,
    random: () => 0.5,
    reconnect: { initialDelayMs: 500, jitter: 0 },
    heartbeat: false,
    session: SESSION,
    ...options,
  });
  const states: ChannelStateChange[] = [];
  const errors: Array<{ code: ChannelErrorCode; message: string }> = [];
  const messages: Array<Envelope<unknown>> = [];
  const sessions: SessionInfo[] = [];
  channel.onStateChange((c) => states.push(c));
  channel.onError((e) => errors.push({ code: e.code, message: e.message }));
  channel.onMessage((m) => messages.push(m));
  channel.onSession((s) => sessions.push(s));
  return { channel, states, errors, messages, sessions };
}

const welcome = (over: Record<string, unknown> = {}, envOver: Partial<Envelope<unknown>> = {}): string =>
  JSON.stringify(
    envelope(
      'session.welcome',
      { sessionId: 'sess_1', protocol: 1, capabilities: ['agent-runs.v1', 'voice.v1'], ...over },
      { id: 's-1', ...envOver },
    ),
  );

const sentTypes = (socket: FakeSocket): string[] => socket.sent.map((s) => JSON.parse(s).type);
const helloOf = (socket: FakeSocket): Envelope<Record<string, any>> =>
  JSON.parse(socket.sent.find((s) => JSON.parse(s).type === 'session.hello') as string);

/** Ouvre le socket (le « serveur » accepte), sans encore répondre à la poignée de main. */
async function connectOnly(channel: AgentChannel): Promise<{ socket: FakeSocket; opened: Promise<void> }> {
  const opened = channel.open();
  opened.catch(() => undefined);
  await vi.advanceTimersByTimeAsync(0);
  const socket = last();
  socket.open();
  return { socket, opened };
}

/** Ouvre le socket et fait répondre le serveur : le canal est prêt. */
async function readyChannel(channel: AgentChannel, over: Record<string, unknown> = {}): Promise<FakeSocket> {
  const { socket, opened } = await connectOnly(channel);
  socket.receive(welcome(over));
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
});

/* ───────── session.hello ───────── */

describe('session.hello', () => {
  it('est envoyé dès l’ouverture du socket, valide, avec ce que le client demande', async () => {
    const { channel } = make();
    const { socket } = await connectOnly(channel);
    expect(sentTypes(socket)).toEqual(['session.hello']);
    const hello = helloOf(socket);
    expect(validateSessionHello(hello)).toBeNull();
    expect(hello.payload).toEqual({
      clientId: 'tab-1',
      protocol: 1,
      capabilities: ['agent-runs.v1', 'voice.v1'],
      locale: 'fr-FR',
    });
    expect('resumeSessionId' in hello.payload).toBe(false);
    await channel.close();
  });

  it('un hello minimal n’a ni langue ni reprise', async () => {
    const { channel } = make({ session: { clientId: 'tab-2', capabilities: [] } });
    const { socket } = await connectOnly(channel);
    expect(helloOf(socket).payload).toEqual({ clientId: 'tab-2', protocol: 1, capabilities: [] });
    await channel.close();
  });

  it('propose une session à reprendre dès la première ouverture si on le demande', async () => {
    const { channel } = make({ session: { ...SESSION, resumeSessionId: 'sess_old' } });
    const { socket } = await connectOnly(channel);
    expect(helloOf(socket).payload.resumeSessionId).toBe('sess_old');
    await channel.close();
  });

  it('la version du protocole se règle', async () => {
    const { channel } = make({ session: { ...SESSION, protocol: 2 } });
    const { socket } = await connectOnly(channel);
    expect(helloOf(socket).payload.protocol).toBe(2);
    await channel.close();
  });

  it('un hello impossible à envoyer coupe la connexion et déclenche la reconnexion', async () => {
    const { channel } = make();
    const opened = channel.open();
    opened.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    const socket = last();
    socket.throwOnSend = true;
    socket.open();
    expect(socket.closeCall?.code).toBe(4001);
    expect(channel.state).toBe('connecting');
    await channel.close();
  });
});

/* ───────── état « prêt » ───────── */

describe('prêt seulement après session.welcome', () => {
  it('le socket est ouvert mais le canal n’est pas prêt : open() reste en attente', async () => {
    const { channel } = make();
    const { opened } = await connectOnly(channel);
    expect(channel.state).toBe('open');
    expect(channel.ready).toBe(false);
    expect(channel.currentSession).toBeUndefined();
    let settled = false;
    opened.then(
      () => (settled = true),
      () => undefined, // fermé en fin de test : rejet attendu
    );
    await vi.advanceTimersByTimeAsync(1000);
    expect(settled).toBe(false);
    await channel.close();
  });

  it('session.welcome rend le canal prêt, tient open() et annonce la session', async () => {
    const { channel, sessions } = make();
    await readyChannel(channel);
    expect(channel.ready).toBe(true);
    expect(channel.currentSession).toEqual({
      sessionId: 'sess_1',
      protocol: 1,
      capabilities: ['agent-runs.v1', 'voice.v1'],
      resumed: false,
    });
    expect(sessions).toHaveLength(1);
    expect(channel.hasCapability('agent-runs.v1')).toBe(true);
    await channel.close();
  });

  it('un canal sans session configurée est prêt dès que le socket est ouvert', async () => {
    const channel = new AgentChannel({ url: 'ws://x', WebSocket: Ctor, heartbeat: false });
    expect(channel.ready).toBe(false);
    const opened = channel.open();
    await vi.advanceTimersByTimeAsync(0);
    last().open();
    await opened;
    expect(channel.ready).toBe(true);
    expect(channel.currentSession).toBeUndefined();
    expect(channel.hasCapability('agent-runs.v1')).toBe(false);
    await channel.close();
  });

  it('ready est faux hors de l’état open', async () => {
    const { channel } = make();
    expect(channel.ready).toBe(false);
    await channel.close();
    expect(channel.ready).toBe(false);
  });

  it('send refuse tout message applicatif avant session.welcome (NOT_READY), puis l’accepte', async () => {
    const { channel } = make();
    const { socket } = await connectOnly(channel);
    let code: string | undefined;
    try {
      channel.send(envelope('tool.result', { callId: 'c', result: { ok: true, durationMs: 1 } }));
    } catch (error) {
      code = (error as { code: string }).code;
    }
    expect(code).toBe('NOT_READY');
    expect(sentTypes(socket)).toEqual(['session.hello']); // seul le hello est parti
    socket.receive(welcome());
    channel.send(envelope('tool.result', { callId: 'c', result: { ok: true, durationMs: 1 } }));
    expect(sentTypes(socket)).toEqual(['session.hello', 'tool.result']);
    await channel.close();
  });

  it('un message applicatif reçu avant session.welcome est écarté, signalé, jamais remis aux modules', async () => {
    const { channel, errors, messages } = make();
    const { socket } = await connectOnly(channel);
    socket.receive(
      JSON.stringify(envelope('tool.call', { callId: 'c', tool: 'ui.click', arguments: {} }, { id: 'early' })),
    );
    expect(messages).toHaveLength(0);
    expect(errors).toHaveLength(1);
    expect(errors[0].code).toBe('NOT_READY');
    expect(errors[0].message).toContain('tool.call');
    socket.receive(welcome());
    socket.receive(
      JSON.stringify(envelope('tool.call', { callId: 'c', tool: 'ui.click', arguments: {} }, { id: 'late' })),
    );
    expect(messages.map((m) => m.id)).toEqual(['late']);
    await channel.close();
  });

  it('session.welcome n’est pas remis aux abonnés (négociation interne)', async () => {
    const { channel, messages } = make();
    await readyChannel(channel);
    expect(messages).toHaveLength(0);
    await channel.close();
  });

  it('sans session configurée, session.welcome est remis aux abonnés comme tout message (l’application négocie elle-même)', async () => {
    const channel = new AgentChannel({ url: 'ws://x', WebSocket: Ctor, heartbeat: false });
    const messages: Array<Envelope<unknown>> = [];
    channel.onMessage((m) => messages.push(m));
    const opened = channel.open();
    await vi.advanceTimersByTimeAsync(0);
    last().open();
    await opened;
    last().receive(welcome());
    expect(messages.map((m) => m.type)).toEqual(['session.welcome']);
    await channel.close();
  });

  it('un type de message inconnu, une fois prêt, est remis tel quel : l’ajout d’un message ne casse pas le client', async () => {
    const { channel, messages, errors } = make();
    const socket = await readyChannel(channel);
    socket.receive(JSON.stringify(envelope('futur.message', { x: 1 })));
    expect(messages.map((m) => m.type)).toEqual(['futur.message']);
    expect(errors).toEqual([]);
    await channel.close();
  });

  it('un abonné aux sessions qui lève une exception est signalé sans casser le canal', async () => {
    const { channel, errors } = make();
    channel.onSession(() => {
      throw new Error('bug');
    });
    await readyChannel(channel);
    expect(errors.map((e) => e.code)).toContain('LISTENER_ERROR');
    expect(channel.ready).toBe(true);
    await channel.close();
  });

  it('un abonné aux sessions qui se désabonne ne reçoit plus rien', async () => {
    const { channel } = make();
    const seen: string[] = [];
    const off = channel.onSession((s) => seen.push(s.sessionId));
    off();
    await readyChannel(channel);
    expect(seen).toEqual([]);
    await channel.close();
  });

  it('un abonné aux sessions qui lève autre chose qu’une Error est signalé avec son texte', async () => {
    const { channel, errors } = make();
    channel.onSession(() => {
      throw 'session refusée'; // eslint-disable-line @typescript-eslint/only-throw-error
    });
    await readyChannel(channel);
    expect(errors.some((e) => e.message === 'session refusée')).toBe(true);
    await channel.close();
  });
});

/* ───────── négociation des capacités ───────── */

describe('négociation des capacités', () => {
  it('le serveur accepte tout : toutes les capacités demandées sont utilisables', async () => {
    const { channel } = make();
    await readyChannel(channel, { capabilities: ['agent-runs.v1', 'voice.v1'] });
    expect([...(channel.currentSession?.capabilities ?? [])]).toEqual(['agent-runs.v1', 'voice.v1']);
    expect(channel.hasCapability('agent-runs.v1')).toBe(true);
    expect(channel.hasCapability('voice.v1')).toBe(true);
    await channel.close();
  });

  it('le serveur accepte partiellement : seules les capacités retenues sont utilisables', async () => {
    const { channel } = make();
    await readyChannel(channel, { capabilities: ['agent-runs.v1'] });
    expect([...(channel.currentSession?.capabilities ?? [])]).toEqual(['agent-runs.v1']);
    expect(channel.hasCapability('agent-runs.v1')).toBe(true);
    expect(channel.hasCapability('voice.v1')).toBe(false);
    await channel.close();
  });

  it('le serveur refuse tout : la session existe, aucune capacité n’est utilisable, le canal reste ouvert (serveur ancien)', async () => {
    const { channel } = make();
    await readyChannel(channel, { capabilities: [] });
    expect(channel.ready).toBe(true);
    expect([...(channel.currentSession?.capabilities ?? [])]).toEqual([]);
    expect(channel.hasCapability('agent-runs.v1')).toBe(false);
    expect(channel.state).toBe('open');
    await channel.close();
  });

  it('un serveur ne peut pas imposer une capacité qui n’a pas été demandée', async () => {
    const { channel } = make();
    await readyChannel(channel, { capabilities: ['agent-runs.v1', 'admin.v1', 'voice.v1'] });
    expect([...(channel.currentSession?.capabilities ?? [])]).toEqual(['agent-runs.v1', 'voice.v1']);
    expect(channel.hasCapability('admin.v1')).toBe(false);
    await channel.close();
  });

  it('l’ordre des capacités retenues est celui de la demande', async () => {
    const { channel } = make({ session: { clientId: 't', capabilities: ['b.v1', 'a.v1', 'c.v1'] } });
    await readyChannel(channel, { capabilities: ['c.v1', 'a.v1', 'b.v1'] });
    expect([...(channel.currentSession?.capabilities ?? [])]).toEqual(['b.v1', 'a.v1', 'c.v1']);
    await channel.close();
  });
});

/* ───────── échecs de la poignée de main ───────── */

describe('échecs de la poignée de main', () => {
  it('sans réponse dans le délai : erreur, connexion coupée (4001), reconnexion, nouveau hello', async () => {
    const { channel, errors, states } = make({ session: { ...SESSION, welcomeTimeoutMs: 3000 } });
    const { socket, opened } = await connectOnly(channel);
    opened.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(2999);
    expect(channel.state).toBe('open');
    await vi.advanceTimersByTimeAsync(1);
    expect(errors[0]).toMatchObject({ code: 'HANDSHAKE_FAILED' });
    expect(errors[0].message).toContain('3000 ms');
    expect(socket.closeCall).toEqual({ code: 4001, reason: 'poignée de main expirée' });
    expect(states.at(-1)).toMatchObject({ state: 'connecting', attempt: 1, delayMs: 500 });
    await vi.advanceTimersByTimeAsync(500);
    expect(FakeSocket.instances).toHaveLength(2);
    last().open();
    expect(sentTypes(last())).toEqual(['session.hello']);
    await channel.close();
  });

  it('le délai par défaut est de 5 secondes', async () => {
    const { channel, errors } = make();
    await connectOnly(channel);
    await vi.advanceTimersByTimeAsync(4999);
    expect(errors).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(errors).toHaveLength(1);
    await channel.close();
  });

  it('un welcome invalide est signalé avec la phrase du validateur, et la connexion est coupée puis rétablie', async () => {
    const { channel, errors } = make();
    const { socket } = await connectOnly(channel);
    socket.receive(JSON.stringify(envelope('session.welcome', { protocol: 1, capabilities: [] })));
    expect(errors[0].code).toBe('HANDSHAKE_FAILED');
    expect(errors[0].message).toContain('payload.sessionId');
    expect(socket.closeCall?.code).toBe(4001);
    expect(channel.state).toBe('connecting');
    expect(channel.ready).toBe(false);
    await channel.close();
  });

  it('un protocole incompatible ferme sans reconnexion : réessayer ne servirait à rien', async () => {
    const { channel, errors, states } = make();
    const { socket, opened } = await connectOnly(channel);
    const rejection = expect(opened).rejects.toThrow('protocol-mismatch');
    socket.receive(welcome({ protocol: 7 }));
    expect(errors[0].code).toBe('HANDSHAKE_FAILED');
    expect(errors[0].message).toContain('version 7');
    expect(socket.closeCall).toEqual({ code: 4002, reason: 'protocole incompatible' });
    expect(states.at(-1)).toMatchObject({ state: 'closed', reason: 'protocol-mismatch', code: 4002 });
    await rejection;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('un client qui parle une autre version accepte un serveur de la même version', async () => {
    const { channel } = make({ session: { ...SESSION, protocol: 2 } });
    await readyChannel(channel, { protocol: 2 });
    expect(channel.currentSession?.protocol).toBe(2);
    await channel.close();
  });

  it('un second session.welcome sur une connexion déjà prête est écarté sans toucher à la session', async () => {
    const { channel, errors, sessions } = make();
    const socket = await readyChannel(channel);
    socket.receive(welcome({ sessionId: 'sess_pirate', capabilities: ['agent-runs.v1', 'voice.v1'] }, { id: 's-2' }));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ code: 'HANDSHAKE_FAILED' });
    expect(errors[0].message).toContain('inattendu');
    expect(channel.currentSession?.sessionId).toBe('sess_1');
    expect(sessions).toHaveLength(1);
    await channel.close();
  });

  it('close() pendant la poignée de main : open() est rejeté, aucune minuterie ne reste', async () => {
    const { channel } = make();
    const { opened } = await connectOnly(channel);
    const rejection = expect(opened).rejects.toThrow('closed-by-client');
    await channel.close();
    await rejection;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('une réponse tardive après la fermeture ne ressuscite rien', async () => {
    const { channel, sessions } = make();
    const { socket, opened } = await connectOnly(channel);
    opened.catch(() => undefined);
    const onmessage = socket.onmessage;
    await channel.close();
    onmessage?.({ data: welcome() });
    expect(sessions).toHaveLength(0);
    expect(channel.ready).toBe(false);
  });
});

/* ───────── reconnexion et reprise ───────── */

describe('reconnexion : la poignée de main est refaite à chaque ouverture', () => {
  it('après une coupure : plus prêt, session effacée, nouveau hello avec la session précédente à reprendre', async () => {
    const { channel } = make();
    const first = await readyChannel(channel, { sessionId: 'sess_1' });
    first.serverClose(1006);
    expect(channel.ready).toBe(false);
    expect(channel.currentSession).toBeUndefined();
    expect(channel.hasCapability('agent-runs.v1')).toBe(false);
    await vi.advanceTimersByTimeAsync(500);
    const second = last();
    second.open();
    expect(helloOf(second).payload.resumeSessionId).toBe('sess_1');
    expect(channel.ready).toBe(false); // pas prêt avant le welcome de la nouvelle connexion
    second.receive(welcome({ sessionId: 'sess_1' }));
    expect(channel.ready).toBe(true);
    expect(channel.currentSession?.resumed).toBe(true);
    await channel.close();
  });

  it('si le serveur ne reprend pas la session, `resumed` est faux et la nouvelle session est retenue', async () => {
    const { channel, sessions } = make();
    const first = await readyChannel(channel, { sessionId: 'sess_1' });
    first.serverClose(1006);
    await vi.advanceTimersByTimeAsync(500);
    last().open();
    last().receive(welcome({ sessionId: 'sess_2' }));
    expect(channel.currentSession).toMatchObject({ sessionId: 'sess_2', resumed: false });
    expect(sessions.map((s) => s.sessionId)).toEqual(['sess_1', 'sess_2']);
    // et la suivante proposera la nouvelle
    last().serverClose(1006);
    // Cette seconde coupure survient avant que la connexion soit stable : le recul a doublé (1 000 ms).
    await vi.advanceTimersByTimeAsync(1000);
    last().open();
    expect(helloOf(last()).payload.resumeSessionId).toBe('sess_2');
    await channel.close();
  });

  it('`resumed` est vrai si le serveur reprend la session demandée dès la première ouverture', async () => {
    const { channel } = make({ session: { ...SESSION, resumeSessionId: 'sess_old' } });
    await readyChannel(channel, { sessionId: 'sess_old' });
    expect(channel.currentSession?.resumed).toBe(true);
    await channel.close();
  });

  it('la session annoncée reste proposée à la reprise après une fermeture voulue puis une réouverture', async () => {
    const { channel } = make();
    await readyChannel(channel, { sessionId: 'sess_1' });
    await channel.close();
    const reopened = channel.open();
    reopened.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    last().open();
    expect(helloOf(last()).payload.resumeSessionId).toBe('sess_1');
    await channel.close();
  });

  it('une coupure pendant la poignée de main de la reconnexion reprend le cycle sans fuite', async () => {
    const { channel } = make();
    const first = await readyChannel(channel);
    first.serverClose(1006);
    await vi.advanceTimersByTimeAsync(500);
    last().open(); // hello envoyé, welcome attendu
    last().serverClose(1006); // le serveur coupe avant de répondre
    expect(channel.state).toBe('connecting');
    expect(channel.attempts).toBe(2);
    await channel.close();
    expect(vi.getTimerCount()).toBe(0);
  });
});

/* ───────── battement négocié ───────── */

describe('battement annoncé par le serveur', () => {
  const heartbeat = { intervalMs: 10_000, timeoutMs: 400 };
  const pings = (socket: FakeSocket): number => socket.sent.filter((s) => JSON.parse(s).type === 'ping').length;

  it('aucun ping n’est envoyé avant session.welcome', async () => {
    const { channel } = make({
      heartbeat: { intervalMs: 1000, timeoutMs: 400 },
      session: { ...SESSION, welcomeTimeoutMs: 60_000 },
    });
    const { socket } = await connectOnly(channel);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(pings(socket)).toBe(0);
    await channel.close();
  });

  it('un battement plus court que le réglage est adopté', async () => {
    const { channel } = make({ heartbeat });
    const socket = await readyChannel(channel, { heartbeatMs: 3000 });
    await vi.advanceTimersByTimeAsync(2999);
    expect(pings(socket)).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(pings(socket)).toBe(1);
    await channel.close();
  });

  it('un battement plus long que le réglage ne le rallonge jamais', async () => {
    const { channel } = make({ heartbeat });
    const socket = await readyChannel(channel, { heartbeatMs: 60_000 });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(pings(socket)).toBe(1);
    await channel.close();
  });

  it('un battement annoncé trop court est ramené à une seconde : le serveur ne peut pas faire marteler le client', async () => {
    const { channel } = make({ heartbeat });
    const socket = await readyChannel(channel, { heartbeatMs: 5 });
    await vi.advanceTimersByTimeAsync(999);
    expect(pings(socket)).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(pings(socket)).toBe(1);
    await channel.close();
  });

  it('sans annonce du serveur, le réglage s’applique', async () => {
    const { channel } = make({ heartbeat });
    const socket = await readyChannel(channel);
    await vi.advanceTimersByTimeAsync(9999);
    expect(pings(socket)).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(pings(socket)).toBe(1);
    await channel.close();
  });

  it('heartbeat désactivé : l’annonce du serveur est sans effet', async () => {
    const { channel } = make({ heartbeat: false });
    const socket = await readyChannel(channel, { heartbeatMs: 1000 });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(pings(socket)).toBe(0);
    expect(channel.currentSession?.heartbeatMs).toBe(1000);
    await channel.close();
  });

  it('le battement annoncé revient au réglage à la connexion suivante si le serveur n’en annonce plus', async () => {
    const { channel } = make({ heartbeat, reconnect: { initialDelayMs: 500, jitter: 0 } });
    const first = await readyChannel(channel, { heartbeatMs: 2000 });
    first.serverClose(1006);
    await vi.advanceTimersByTimeAsync(500);
    last().open();
    last().receive(welcome());
    await vi.advanceTimersByTimeAsync(9999);
    expect(pings(last())).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(pings(last())).toBe(1);
    await channel.close();
  });
});

/* ───────── configuration ───────── */

describe('configuration de la session', () => {
  const bad = (session: Partial<NonNullable<AgentChannelOptions['session']>>) => () =>
    new AgentChannel({ url: 'ws://x', WebSocket: Ctor, session: { clientId: 't', capabilities: [], ...session } });

  it.each([
    ['clientId vide', { clientId: '' }, 'payload.clientId'],
    ['clientId avec espace', { clientId: 'tab 1' }, 'payload.clientId'],
    ['capacité mal formée', { capabilities: ['Agent Runs'] }, 'payload.capabilities[0]'],
    ['capacité en double', { capabilities: ['a.v1', 'a.v1'] }, 'en double'],
    ['version du protocole nulle', { protocol: 0 }, 'payload.protocol'],
    ['reprise mal formée', { resumeSessionId: 'sess 1' }, 'payload.resumeSessionId'],
    ['langue trop longue', { locale: 'x'.repeat(40) }, 'payload.locale'],
  ] as const)('refuse : %s, avec la phrase du validateur', (_label, session, expected) => {
    expect(bad(session as never)).toThrow(RangeError);
    expect(bad(session as never)).toThrow(`session : ${expected.startsWith('payload') ? '' : ''}`);
    expect(bad(session as never)).toThrow(expected);
  });

  it('refuse un délai de réponse nul', () => {
    expect(bad({ welcomeTimeoutMs: 0 })).toThrow('session.welcomeTimeoutMs');
  });

  it('accepte une configuration complète', () => {
    expect(
      bad({
        locale: 'fr-FR',
        protocol: 1,
        resumeSessionId: 'sess_1',
        welcomeTimeoutMs: 1000,
        capabilities: ['agent-runs.v1'],
      }),
    ).not.toThrow();
  });
});
