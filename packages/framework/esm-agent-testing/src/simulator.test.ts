import WebSocket from 'ws';
import { afterEach, describe, expect, it } from 'vitest';
import {
  TOOL_CALL_AUDIENCE,
  checkClaimsTimeWindow,
  matchSignedPayload,
  toolCallFromClaims,
  validateEnvelope,
  validateRunEvent,
  validateToolCall,
  validateToolCallClaims,
} from '@egen-civitas/esm-agent-protocol';
import type { Envelope, JournalEvent, SessionWelcomePayload, ToolCallPayload } from '@egen-civitas/esm-agent-protocol';
import { createTestSigner, verifyTestJws } from './signing.js';
import type { TestSigner } from './signing.js';
import { ChannelSimulator, createChannelSimulator } from './simulator.js';
import type { SimulatorOptions } from './simulator.js';

/* ───────── Aides : un faux « navigateur » qui parle au simulateur ───────── */

interface Client {
  ws: WebSocket;
  /** Messages reçus du simulateur, dans l'ordre. */
  messages: Array<Envelope<any>>;
  /** Textes bruts reçus, y compris ceux qui ne sont pas du JSON. */
  raw: string[];
  closed: Array<{ code: number; reason: string }>;
  send(type: string, payload: unknown, over?: Partial<Envelope<unknown>>): Envelope<unknown>;
  waitFor(type: string, timeoutMs?: number): Promise<Envelope<any>>;
}

const sims: ChannelSimulator[] = [];
const clients: Client[] = [];

async function startSim(options?: SimulatorOptions): Promise<ChannelSimulator> {
  const sim = createChannelSimulator(options);
  sims.push(sim);
  await sim.start();
  return sim;
}

let clientSeq = 0;
async function connect(url: string): Promise<Client> {
  const ws = new WebSocket(url);
  const messages: Array<Envelope<any>> = [];
  const raw: string[] = [];
  const closed: Array<{ code: number; reason: string }> = [];
  ws.on('message', (data) => {
    const text = data.toString();
    raw.push(text);
    try {
      messages.push(JSON.parse(text));
    } catch {
      // Texte qui n'est pas du JSON : conservé dans `raw` seulement.
    }
  });
  ws.on('close', (code, reason) => closed.push({ code, reason: reason.toString() }));
  ws.on('error', () => undefined);
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  const client: Client = {
    ws,
    messages,
    raw,
    closed,
    send(type, payload, over = {}) {
      const message = { v: 1, id: `c-${++clientSeq}`, type, ts: Date.now(), payload, ...over };
      ws.send(JSON.stringify(message));
      return message;
    },
    async waitFor(type, timeoutMs = 3000) {
      const deadline = Date.now() + timeoutMs;
      for (;;) {
        const found = messages.find((m) => m.type === type);
        if (found) return found;
        if (Date.now() > deadline) throw new Error(`Le client n'a pas reçu « ${type} » en ${timeoutMs} ms`);
        await new Promise((r) => setTimeout(r, 10));
      }
    },
  };
  clients.push(client);
  return client;
}

const until = async (probe: () => boolean, timeoutMs = 3000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!probe()) {
    if (Date.now() > deadline) throw new Error('Condition non remplie à temps');
    await new Promise((r) => setTimeout(r, 10));
  }
};

afterEach(async () => {
  for (const c of clients.splice(0)) c.ws.terminate();
  await Promise.all(sims.splice(0).map((s) => s.stop()));
});

const journalEvent = (seq = 1): JournalEvent => ({
  eventId: `evt_${seq}`,
  runId: 'run_01',
  seq,
  ts: '2026-11-25T10:42:17.318Z',
  type: 'run.started',
  actor: { kind: 'user', id: 'u_awa' },
  data: { request: 'Inscris Jean Mbadinga' },
  prevHash: '',
  schemaVersion: 1,
});

/**
 * Ce que fera le navigateur d'un ordre reçu (étape F2.4), avec les fonctions du protocole :
 * message valide, signature et en-tête corrects, claims conformes, destinataire et session, heure,
 * identité entre le message en clair et ce qui est signé. Renvoie l'ordre à exécuter, tiré des claims.
 */
function acceptOrder(
  order: Envelope<unknown>,
  context: { jwks: TestSigner['jwks']; sessionId: string; nowMs: number },
): ReturnType<typeof toolCallFromClaims> {
  const invalid = validateToolCall(order);
  if (invalid !== null) throw new Error(`message : ${invalid}`);
  const payload = order.payload as ToolCallPayload;
  if (payload.jws === undefined) throw new Error('ordre non signé');
  const claims = verifyTestJws(payload.jws, context.jwks); // signature, algorithme, type d'en-tête
  const badClaims = validateToolCallClaims(claims);
  if (badClaims !== null) throw new Error(badClaims);
  if (claims.aud !== TOOL_CALL_AUDIENCE) throw new Error('destinataire incorrect');
  if (claims.sub !== context.sessionId) throw new Error('session incorrecte');
  const late = checkClaimsTimeWindow(claims, context.nowMs / 1000);
  if (late !== null) throw new Error(late);
  const mismatch = matchSignedPayload(payload, claims);
  if (mismatch !== null) throw new Error(mismatch);
  return toolCallFromClaims(claims);
}

/* ───────── La démonstration de F1.7 ───────── */

describe('démonstration : un tool.call envoyé, un tool.result reçu à travers le simulateur', () => {
  it('de bout en bout : accueil, ordre signé vérifié avant d’agir, résultat renvoyé', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);

    // 1. Le navigateur se présente ; le serveur répond avec la session et les capacités retenues.
    browser.send('session.hello', { clientId: 'tab-1', protocol: 1, capabilities: ['agent-runs.v1', 'inconnue.v9'] });
    const hello = await sim.waitFor('session.hello');
    expect(hello.payload).toMatchObject({ clientId: 'tab-1', protocol: 1 });
    const welcome = (await browser.waitFor('session.welcome')) as Envelope<SessionWelcomePayload>;
    expect(validateEnvelope(welcome)).toBeNull();
    expect(welcome.payload.capabilities).toEqual(['agent-runs.v1']);

    // 2. Le simulateur envoie un ordre signé.
    const sent = await sim.sendToolCall({
      tool: 'ui.click',
      arguments: { target: { role: 'button', name: 'Enregistrer' } },
      runId: 'run_01',
      actionId: 'a14',
      timeoutMs: 10_000,
    });

    // 3. Le navigateur le reçoit et applique toute la chaîne de vérification ; il exécute le contenu SIGNÉ.
    const order = await browser.waitFor('tool.call');
    expect(order.id).toBe(sent.id);
    const call = acceptOrder(order, { jwks: sim.signer.jwks, sessionId: welcome.payload.sessionId, nowMs: Date.now() });
    expect(call).toEqual({
      callId: (order.payload as ToolCallPayload).callId,
      tool: 'ui.click',
      arguments: { target: { role: 'button', name: 'Enregistrer' } },
      timeoutMs: 10_000,
      runId: 'run_01',
      actionId: 'a14',
    });

    // 4. Il répond par un tool.result normalisé.
    browser.send(
      'tool.result',
      { callId: call.callId, result: { ok: true, durationMs: 42, observation: { route: '/personnes/42' } } },
      { replyTo: order.id },
    );

    // 5. Le simulateur le reçoit.
    const result = await sim.waitFor('tool.result');
    expect(validateEnvelope(result)).toBeNull();
    expect(result.replyTo).toBe(sent.id);
    expect(result.payload).toEqual({
      callId: call.callId,
      result: { ok: true, durationMs: 42, observation: { route: '/personnes/42' } },
    });
  });
});

/* ───────── Cycle de vie ───────── */

describe('cycle de vie', () => {
  it('écoute sur la boucle locale, sur un port libre', async () => {
    const sim = await startSim();
    expect(sim.url).toMatch(/^ws:\/\/127\.0\.0\.1:\d+$/);
  });

  it('refuse de démarrer deux fois', async () => {
    const sim = await startSim();
    await expect(sim.start()).rejects.toThrow('déjà démarré');
  });

  it('url n’est pas disponible avant start()', () => {
    expect(() => createChannelSimulator().url).toThrow('non démarré');
  });

  it('stop coupe les navigateurs connectés et libère le port', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    await sim.stop();
    await until(() => browser.closed.length > 0);
    expect(sim.connected).toBe(0);
    expect(() => sim.url).toThrow('non démarré');
    await sim.stop(); // idempotent
  });

  it('compte les connexions et les navigateurs connectés', async () => {
    const sim = await startSim();
    expect(sim.connected).toBe(0);
    await connect(sim.url);
    await connect(sim.url);
    await until(() => sim.connected === 2);
    expect(sim.connectionCount).toBe(2);
  });

  it('envoie à tous les navigateurs connectés', async () => {
    const sim = await startSim();
    const a = await connect(sim.url);
    const b = await connect(sim.url);
    await until(() => sim.connected === 2);
    await sim.sendToolCall({ tool: 'navigate', signed: false });
    expect((await a.waitFor('tool.call')).type).toBe('tool.call');
    expect((await b.waitFor('tool.call')).type).toBe('tool.call');
  });

  it('envoyer sans navigateur connecté échoue clairement', async () => {
    const sim = await startSim();
    await expect(sim.sendToolCall({ tool: 'navigate' })).rejects.toThrow('Aucun navigateur connecté');
  });
});

/* ───────── Ordres signés ───────── */

describe('ordres signés', () => {
  const fixedClock = () => 1_700_000_000_000;

  it('claims : destinataire, session, dates, jti = callId, run et action', async () => {
    const sim = await startSim({ clock: fixedClock });
    const order = sim.toolCall({ tool: 'ui.click', callId: 'call-9', runId: 'run_01', actionId: 'a14' });
    const claims = verifyTestJws((order.payload as ToolCallPayload).jws as string, sim.signer.jwks);
    expect(claims).toEqual({
      aud: 'egen-agent:frontend',
      sub: 'session-test',
      iat: 1_700_000_000,
      exp: 1_700_000_120,
      jti: 'call-9',
      tool: 'ui.click',
      arguments: {},
      runId: 'run_01',
      actionId: 'a14',
    });
  });

  it('destinataire, session et durée de validité se règlent', async () => {
    const sim = await startSim({ clock: fixedClock, audience: 'autre-front', subject: 'session-9', ttlSeconds: 30 });
    const claims = verifyTestJws(
      (sim.toolCall({ tool: 'navigate' }).payload as ToolCallPayload).jws as string,
      sim.signer.jwks,
    );
    expect(claims).toMatchObject({ aud: 'autre-front', sub: 'session-9', exp: 1_700_000_030 });
  });

  it('sans run ni action, ces claims sont absents', async () => {
    const sim = await startSim();
    const claims = verifyTestJws(
      (sim.toolCall({ tool: 'navigate' }).payload as ToolCallPayload).jws as string,
      sim.signer.jwks,
    );
    expect('runId' in claims).toBe(false);
    expect('actionId' in claims).toBe(false);
  });

  it('signed: false produit un ordre non signé', async () => {
    const sim = await startSim();
    const order = sim.toolCall({ tool: 'navigate', signed: false });
    expect((order.payload as ToolCallPayload).jws).toBeUndefined();
    expect(validateToolCall(order)).toBeNull();
  });

  it('claims permet de fabriquer un ordre invalide : mauvais destinataire, expiré, jti rejoué', async () => {
    const sim = await startSim({ clock: fixedClock });
    const bad = sim.toolCall({
      tool: 'navigate',
      callId: 'c1',
      claims: { aud: 'intrus', exp: 1_699_999_000, jti: 'deja-vu' },
    });
    const claims = verifyTestJws((bad.payload as ToolCallPayload).jws as string, sim.signer.jwks);
    expect(claims).toMatchObject({ aud: 'intrus', exp: 1_699_999_000, jti: 'deja-vu' });
    expect((bad.payload as ToolCallPayload).callId).toBe('c1');
  });

  it('un autre signataire produit un ordre que la clé du simulateur ne vérifie pas', async () => {
    const sim = await startSim();
    const rogue = createTestSigner({ kid: sim.signer.kid });
    const order = sim.toolCall({ tool: 'navigate', signer: rogue });
    expect(() => verifyTestJws((order.payload as ToolCallPayload).jws as string, sim.signer.jwks)).toThrow(
      'signature invalide',
    );
  });

  it('un signataire fourni à la construction est utilisé', async () => {
    const signer = createTestSigner({ kid: 'fourni' });
    const sim = await startSim({ signer });
    expect(sim.signer).toBe(signer);
    expect(() =>
      verifyTestJws((sim.toolCall({ tool: 'navigate' }).payload as ToolCallPayload).jws as string, signer.jwks),
    ).not.toThrow();
  });

  it('les identifiants générés sont uniques', async () => {
    const sim = await startSim();
    const ids = [sim.toolCall({ tool: 'a' }), sim.toolCall({ tool: 'a' }), sim.envelope('ping', {})].map((m) => m.id);
    expect(new Set(ids).size).toBe(3);
    expect(new Set([sim.toolCall({ tool: 'a' }).payload.callId, sim.toolCall({ tool: 'a' }).payload.callId]).size).toBe(
      2,
    );
  });

  it('sendToolCancel envoie un tool.cancel', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    await sim.sendToolCancel('call-3');
    expect((await browser.waitFor('tool.cancel')).payload).toEqual({ callId: 'call-3' });
  });

  it('sendRunEvent envoie un run.event valide', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    await sim.sendRunEvent(journalEvent(7));
    const message = await browser.waitFor('run.event');
    expect(validateRunEvent(message)).toBeNull();
    expect(message.payload).toMatchObject({ runId: 'run_01', seq: 7 });
  });
});

/* ───────── Pannes simulées ───────── */

describe('coupure de connexion', () => {
  it('dropConnection coupe sans fermeture propre ; le navigateur peut se reconnecter', async () => {
    const sim = await startSim();
    const first = await connect(sim.url);
    await sim.waitForConnection();
    await sim.dropConnection();
    await until(() => first.closed.length > 0);
    expect(first.closed[0].code).toBe(1006); // fermeture anormale : aucune trame de fermeture reçue
    expect(sim.connected).toBe(0);
    await expect(sim.sendToolCall({ tool: 'navigate' })).rejects.toThrow('Aucun navigateur connecté');

    const second = await connect(sim.url);
    await sim.waitForConnection(2);
    expect(sim.connectionCount).toBe(2);
    await sim.sendToolCall({ tool: 'navigate', signed: false });
    expect((await second.waitFor('tool.call')).type).toBe('tool.call');
  });

  it('closeConnection ferme proprement avec un code et un motif', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    await sim.closeConnection(4001, 'session expirée');
    await until(() => browser.closed.length > 0);
    expect(browser.closed[0]).toEqual({ code: 4001, reason: 'session expirée' });
    expect(sim.closes[0]).toEqual({ code: 4001, reason: 'session expirée' });
  });

  it('closeConnection ferme par défaut avec le code 1000', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    await sim.closeConnection();
    await until(() => browser.closed.length > 0);
    expect(browser.closed[0].code).toBe(1000);
  });
});

describe('latence', () => {
  it('retarde chaque message d’au moins la durée réglée', async () => {
    const sim = await startSim({ latencyMs: 150 });
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    const start = Date.now();
    await sim.send(sim.envelope('conversation.delta', { text: 'a' }));
    await browser.waitFor('conversation.delta');
    expect(Date.now() - start).toBeGreaterThanOrEqual(140);
  });

  it('setLatency règle la latence après coup, et 0 la supprime', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    sim.setLatency(200);
    let start = Date.now();
    await sim.send(sim.envelope('pong', { t: 1 }));
    expect(Date.now() - start).toBeGreaterThanOrEqual(190);
    sim.setLatency(0);
    start = Date.now();
    await sim.send(sim.envelope('pong', { t: 2 }));
    expect(Date.now() - start).toBeLessThan(150);
    await until(() => browser.messages.length === 2);
  });

  it('conserve l’ordre des messages', async () => {
    const sim = await startSim({ latencyMs: 30 });
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    await Promise.all([1, 2, 3, 4, 5].map((n) => sim.send(sim.envelope('conversation.delta', { text: String(n) }))));
    await until(() => browser.messages.length === 5);
    expect(browser.messages.map((m) => m.payload.text)).toEqual(['1', '2', '3', '4', '5']);
  });
});

describe('doublons', () => {
  it('sendDuplicate livre le même message, avec le même id, plusieurs fois', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    const message = sim.toolCall({ tool: 'ui.click' });
    await sim.sendDuplicate(message, 3);
    await until(() => browser.messages.length === 3);
    expect(new Set(browser.messages.map((m) => m.id))).toEqual(new Set([message.id]));
    expect(new Set(browser.messages.map((m) => m.payload.callId)).size).toBe(1);
  });

  it('deux fois par défaut', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    await sim.sendDuplicate(sim.envelope('pong', { t: 1 }));
    await until(() => browser.messages.length === 2);
  });
});

describe('message trop gros', () => {
  it('sendOversized envoie un message valide mais énorme, que la borne du protocole refuse', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    await sim.sendOversized(300_000);
    const message = await browser.waitFor('conversation.delta');
    expect(message.payload.text).toHaveLength(300_000);
    expect(validateEnvelope(message)).toContain('trop gros'); // borne par défaut : 256 Ko
    expect(validateEnvelope(message, { maxPayloadBytes: 1_000_000 })).toBeNull();
  });

  it('un message du navigateur au-delà de maxClientMessageBytes ferme la connexion (code 1009)', async () => {
    const sim = await startSim({ maxClientMessageBytes: 1024 });
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    browser.send('conversation.message', { text: 'x'.repeat(5000) });
    await until(() => browser.closed.length > 0);
    expect(browser.closed[0].code).toBe(1009);
    // Côté serveur, `ws` signale 1006 : la trame 1009 est envoyée au navigateur, mais aucun échange de fermeture n'a eu lieu.
    expect(sim.closes[0].code).toBe(1006);
    expect(sim.received).toHaveLength(0);
  });

  it('un message sous la borne passe', async () => {
    const sim = await startSim({ maxClientMessageBytes: 4096 });
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    browser.send('conversation.message', { text: 'court' });
    expect((await sim.waitFor('conversation.message')).payload).toEqual({ text: 'court' });
  });
});

/* ───────── Réception ───────── */

describe('réception', () => {
  it('répond à ping par pong, avec la même valeur et replyTo', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    const ping = browser.send('ping', { t: 123 });
    const pong = await browser.waitFor('pong');
    expect(pong.payload).toEqual({ t: 123 });
    expect(pong.replyTo).toBe(ping.id);
    expect(validateEnvelope(pong)).toBeNull();
  });

  it('autoPong: false ne répond pas', async () => {
    const sim = await startSim({ autoPong: false });
    const browser = await connect(sim.url);
    browser.send('ping', { t: 1 });
    await sim.waitFor('ping');
    await new Promise((r) => setTimeout(r, 150));
    expect(browser.messages).toHaveLength(0);
  });

  it('range à part ce qui n’est pas une enveloppe valide, avec la phrase d’erreur', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    browser.ws.send('pas du json');
    browser.ws.send(JSON.stringify({ v: 1 }));
    browser.ws.send(JSON.stringify({ v: 1, id: 'x', type: 'ping', ts: 1, payload: { __proto__x: 1 }, extra: true }));
    await until(() => sim.invalid.length === 2 && sim.received.length === 1);
    expect(sim.invalid[0]).toEqual({ raw: 'pas du json', error: 'JSON invalide' });
    expect(sim.invalid[1].error).toContain('enveloppe.id');
    expect(sim.received[0].type).toBe('ping');
  });

  it('un message binaire est lu comme du texte', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    browser.ws.send(Buffer.from(JSON.stringify({ v: 1, id: 'b-1', type: 'ping', ts: 1, payload: { t: 5 } })), {
      binary: true,
    });
    expect((await sim.waitFor('ping')).id).toBe('b-1');
  });

  it('un message fragmenté arrive en un seul morceau', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    const big = JSON.stringify({
      v: 1,
      id: 'f-1',
      type: 'conversation.message',
      ts: 1,
      payload: { text: 'y'.repeat(70_000) },
    });
    browser.ws.send(big, { fin: true });
    expect(((await sim.waitFor('conversation.message')).payload as { text: string }).text).toHaveLength(70_000);
  });

  it('sendRaw envoie un texte invalide tel quel', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    await sim.sendRaw('{pas du json');
    await until(() => browser.raw.includes('{pas du json'));
    expect(browser.messages).toHaveLength(0);
  });
});

describe('attente', () => {
  it('waitFor accepte un prédicat', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    browser.send('conversation.message', { text: 'un' });
    browser.send('conversation.message', { text: 'deux' });
    const found = await sim.waitFor(
      (m) => m.type === 'conversation.message' && (m.payload as { text: string }).text === 'deux',
    );
    expect((found.payload as { text: string }).text).toBe('deux');
  });

  it('waitFor regarde d’abord ce qui est déjà reçu, puis attend la suite', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    browser.send('ping', { t: 1 });
    await sim.waitFor('ping');
    expect((await sim.waitFor('ping')).payload).toEqual({ t: 1 }); // déjà reçu
    setTimeout(() => browser.send('context.update', { revision: 1, context: {}, truncated: false, size: 2 }), 50);
    expect((await sim.waitFor('context.update')).type).toBe('context.update'); // à venir
  });

  it('since ignore les messages plus anciens', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    browser.send('ping', { t: 1 });
    await sim.waitFor('ping');
    const after = sim.received.length;
    setTimeout(() => browser.send('ping', { t: 2 }), 50);
    expect(((await sim.waitFor('ping', { since: after })).payload as { t: number }).t).toBe(2);
  });

  it('waitFor échoue après le délai, avec un message explicite', async () => {
    const sim = await startSim();
    await expect(sim.waitFor('tool.result', { timeoutMs: 100 })).rejects.toThrow(
      'Délai dépassé (100 ms) en attendant « tool.result »',
    );
    await expect(sim.waitFor(() => false, { timeoutMs: 50 })).rejects.toThrow('un message correspondant');
  });

  it('waitForConnection et waitForDisconnect échouent après le délai', async () => {
    const sim = await startSim();
    await expect(sim.waitForConnection(1, 80)).rejects.toThrow('la connexion n°1');
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    await expect(sim.waitForDisconnect(80)).rejects.toThrow('la déconnexion');
    browser.ws.terminate();
  });
});

/* ───────── Scénario : le « planificateur scripté » ───────── */

describe('play', () => {
  /** Un navigateur qui répond à chaque tool.call par un tool.result. */
  const autoResponder = (browser: Client): void => {
    browser.ws.on('message', (data) => {
      const m = JSON.parse(data.toString());
      if (m.type === 'tool.call')
        browser.send(
          'tool.result',
          { callId: m.payload.callId, result: { ok: true, durationMs: 1 } },
          { replyTo: m.id },
        );
    });
  };

  it('joue un scénario : ordre, attente du résultat, événement, nouvel ordre', async () => {
    const sim = await startSim();
    autoResponder(await connect(sim.url));
    await sim.waitForConnection();
    const matched = await sim.play([
      { toolCall: { tool: 'navigate', arguments: { route: '/personnes' }, callId: 'c-1' } },
      { expect: 'tool.result' },
      { runEvent: journalEvent(1) },
      { delayMs: 20 },
      { toolCall: { tool: 'ui.click', callId: 'c-2' } },
      { expect: (m) => m.type === 'tool.result' && (m.payload as { callId: string }).callId === 'c-2' },
    ]);
    expect(matched.map((m) => (m.payload as { callId: string }).callId)).toEqual(['c-1', 'c-2']);
  });

  it('chaque expect n’accepte que des messages reçus après le précédent expect satisfait', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    browser.send('ping', { t: 1 }); // reçu AVANT play : ignoré
    await sim.waitFor('ping');
    setTimeout(() => {
      browser.send('ping', { t: 2 });
      browser.send('ping', { t: 3 });
    }, 50);
    const matched = await sim.play([{ expect: 'ping' }, { expect: 'ping' }]);
    expect(matched.map((m) => (m.payload as { t: number }).t)).toEqual([2, 3]);
  });

  it('send envoie une enveloppe telle quelle', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    await sim.play([{ send: sim.envelope('conversation.end', { text: 'fin' }) }]);
    expect((await browser.waitFor('conversation.end')).payload).toEqual({ text: 'fin' });
  });

  it('drop coupe la connexion au milieu du scénario', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    await sim.waitForConnection();
    await sim.play([{ drop: true }]);
    await until(() => browser.closed.length > 0);
    expect(sim.connected).toBe(0);
  });

  it('un expect qui n’aboutit pas fait échouer le scénario avec son délai', async () => {
    const sim = await startSim();
    await connect(sim.url);
    await sim.waitForConnection();
    await expect(sim.play([{ expect: 'tool.result', timeoutMs: 80 }])).rejects.toThrow('Délai dépassé (80 ms)');
  });

  it('renvoie une liste vide pour un scénario sans attente', async () => {
    const sim = await startSim();
    expect(await sim.play([])).toEqual([]);
  });
});

/* ───────── ChannelSimulator est utilisable directement ───────── */

describe('construction', () => {
  it('createChannelSimulator renvoie un ChannelSimulator', () => {
    expect(createChannelSimulator()).toBeInstanceOf(ChannelSimulator);
  });

  it('plusieurs simulateurs coexistent sur des ports différents', async () => {
    const a = await startSim();
    const b = await startSim();
    expect(a.url).not.toBe(b.url);
  });
});

/* ───────── Sécurité : chaque altération d'un ordre est refusée (décision I14) ───────── */

describe('chaîne de vérification côté navigateur', () => {
  const now = 1_700_000_000_000;
  const fixed = () => now;

  async function setup(options: SimulatorOptions = {}) {
    const sim = await startSim({ clock: fixed, ...options });
    return { sim, context: { jwks: sim.signer.jwks, sessionId: 'session-test', nowMs: now } };
  }

  it('accepte un ordre authentique et rend le contenu signé', async () => {
    const { sim, context } = await setup();
    const order = sim.toolCall({
      tool: 'ui.type',
      arguments: { text: 'Mbadinga' },
      callId: 'c1',
      runId: 'run_01',
      actionId: 'a1',
      timeoutMs: 5000,
    });
    expect(acceptOrder(order, context)).toEqual({
      callId: 'c1',
      tool: 'ui.type',
      arguments: { text: 'Mbadinga' },
      timeoutMs: 5000,
      runId: 'run_01',
      actionId: 'a1',
    });
  });

  it('refuse un ordre dont les arguments ont été modifiés après la signature', async () => {
    const { sim, context } = await setup();
    const order = sim.toolCall({ tool: 'ui.type', arguments: { text: 'Mbadinga' } });
    (order.payload as ToolCallPayload).arguments = { text: 'autre valeur' };
    expect(() => acceptOrder(order, context)).toThrow('payload.arguments');
  });

  it('refuse un ordre dont la capacité a été modifiée (ui.click devient ui.upload)', async () => {
    const { sim, context } = await setup();
    const order = sim.toolCall({ tool: 'ui.click' });
    (order.payload as ToolCallPayload).tool = 'ui.upload';
    expect(() => acceptOrder(order, context)).toThrow('payload.tool');
  });

  it('refuse un ordre dont le délai, le run ou l’action ont été modifiés', async () => {
    const { sim, context } = await setup();
    for (const [field, value, expected] of [
      ['timeoutMs', 3_600_000, 'payload.timeoutMs'],
      ['runId', 'run_99', 'payload.runId'],
      ['actionId', 'a99', 'payload.actionId'],
    ] as const) {
      const order = sim.toolCall({ tool: 'ui.click', runId: 'run_01', actionId: 'a1', timeoutMs: 5000 });
      (order.payload as unknown as Record<string, unknown>)[field] = value;
      expect(() => acceptOrder(order, context), field).toThrow(expected);
    }
  });

  it('refuse un ordre rejoué sous un autre callId', async () => {
    const { sim, context } = await setup();
    const order = sim.toolCall({ tool: 'ui.click', callId: 'c1' });
    (order.payload as ToolCallPayload).callId = 'c2';
    expect(() => acceptOrder(order, context)).toThrow('payload.callId');
  });

  it('refuse un ordre dont le contenu signé diffère du contenu en clair (signature de complaisance)', async () => {
    const { sim, context } = await setup();
    const order = sim.toolCall({
      tool: 'ui.click',
      arguments: { target: { name: 'Annuler' } },
      claims: { arguments: { target: { name: 'Supprimer tout' } } },
    });
    expect(() => acceptOrder(order, context)).toThrow('payload.arguments');
  });

  it('refuse un ordre non signé', async () => {
    const { sim, context } = await setup();
    expect(() => acceptOrder(sim.toolCall({ tool: 'ui.click', signed: false }), context)).toThrow('ordre non signé');
  });

  it('refuse un ordre signé par une autre clé', async () => {
    const { sim, context } = await setup();
    const rogue = createTestSigner({ kid: sim.signer.kid });
    expect(() => acceptOrder(sim.toolCall({ tool: 'ui.click', signer: rogue }), context)).toThrow('signature invalide');
  });

  it('refuse un ordre destiné à un autre frontend', async () => {
    const { sim, context } = await setup({ audience: 'egen-agent:autre' });
    expect(() => acceptOrder(sim.toolCall({ tool: 'ui.click' }), context)).toThrow('destinataire incorrect');
  });

  it('refuse un ordre lié à une autre session', async () => {
    const { sim, context } = await setup({ subject: 'session-autre' });
    expect(() => acceptOrder(sim.toolCall({ tool: 'ui.click' }), context)).toThrow('session incorrecte');
  });

  it('refuse un ordre trop ancien, et un ordre daté du futur', async () => {
    const { sim, context } = await setup();
    const order = sim.toolCall({ tool: 'ui.click' });
    expect(() => acceptOrder(order, { ...context, nowMs: now + 400_000 })).toThrow('trop ancien');
    expect(() => acceptOrder(order, { ...context, nowMs: now - 400_000 })).toThrow('futur');
    expect(() => acceptOrder(order, { ...context, nowMs: now + 30_000 })).not.toThrow(); // dérive tolérée
  });

  it('refuse un ordre de durée de vie excessive, même signé par la bonne clé', async () => {
    const { sim, context } = await setup();
    const order = sim.toolCall({ tool: 'ui.click', claims: { exp: now / 1000 + 86_400 } });
    expect(() => acceptOrder(order, context)).toThrow('durée de vie de 120 secondes au plus');
  });

  it('refuse un ordre dont la capacité signée n’est pas un identifiant de capacité', async () => {
    const { sim, context } = await setup();
    const order = sim.toolCall({ tool: 'ui.click', claims: { tool: 'rm -rf /' } });
    expect(() => acceptOrder(order, context)).toThrow('claims.tool');
  });
});

/* ───────── session.welcome ───────── */

describe('session.welcome', () => {
  it('annonce la session et ne retient que les capacités demandées que le serveur sert', async () => {
    const sim = await startSim({
      subject: 'sess_42',
      capabilities: ['agent-runs.v1', 'voice.v1'],
      heartbeatMs: 25_000,
    });
    const browser = await connect(sim.url);
    const hello = browser.send('session.hello', {
      clientId: 't',
      protocol: 1,
      capabilities: ['voice.v1', 'agent-runs.v1', 'inconnue.v9'],
    });
    const welcome = await browser.waitFor('session.welcome');
    expect(validateEnvelope(welcome)).toBeNull();
    expect(welcome.payload).toEqual({
      sessionId: 'sess_42',
      protocol: 1,
      capabilities: ['voice.v1', 'agent-runs.v1'],
      heartbeatMs: 25_000,
    });
    expect(welcome.replyTo).toBe(hello.id);
  });

  it('le sessionId annoncé est le sub des ordres signés', async () => {
    const sim = await startSim({ subject: 'sess_42' });
    const browser = await connect(sim.url);
    browser.send('session.hello', { clientId: 't', protocol: 1, capabilities: [] });
    const welcome = (await browser.waitFor('session.welcome')) as Envelope<SessionWelcomePayload>;
    const order = sim.toolCall({ tool: 'navigate' });
    expect(verifyTestJws((order.payload as ToolCallPayload).jws as string, sim.signer.jwks).sub).toBe(
      welcome.payload.sessionId,
    );
  });

  it('sans capacité demandée, aucune capacité n’est retenue ; le battement n’est annoncé que s’il est réglé', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    browser.send('session.hello', { clientId: 't', protocol: 1, capabilities: [] });
    const welcome = await browser.waitFor('session.welcome');
    expect(welcome.payload.capabilities).toEqual([]);
    expect('heartbeatMs' in welcome.payload).toBe(false);
  });

  it('un hello dont les capacités sont absentes ou mal formées ne fait pas échouer le serveur', async () => {
    const sim = await startSim();
    const browser = await connect(sim.url);
    browser.ws.send(
      JSON.stringify({ v: 1, id: 'h-1', type: 'session.hello', ts: 1, payload: { clientId: 't', protocol: 1 } }),
    );
    expect((await browser.waitFor('session.welcome')).payload.capabilities).toEqual([]);
  });

  it('annonce la version de protocole réglée : un serveur incompatible se simule', async () => {
    const sim = await startSim({ protocol: 7 });
    const browser = await connect(sim.url);
    browser.send('session.hello', { clientId: 't', protocol: 1, capabilities: [] });
    expect((await browser.waitFor('session.welcome')).payload.protocol).toBe(7);
  });

  it('autoWelcome: false ne répond pas', async () => {
    const sim = await startSim({ autoWelcome: false });
    const browser = await connect(sim.url);
    browser.send('session.hello', { clientId: 't', protocol: 1, capabilities: ['agent-runs.v1'] });
    await sim.waitFor('session.hello');
    await new Promise((r) => setTimeout(r, 150));
    expect(browser.messages).toHaveLength(0);
  });
});
