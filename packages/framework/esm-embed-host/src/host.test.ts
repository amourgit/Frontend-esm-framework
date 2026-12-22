// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectToEgen } from '@egen-civitas/esm-embed-client';
import { effectiveGrants, effectiveIframe } from '@egen-civitas/esm-embed-protocol';
import { createEmbedHost, type EmbedHost, type HostProviders } from './index.js';

const SHELL = 'https://shell.exemple.org';
const APP = 'https://studio.exemple.org';
const MODULE = '@acme/esm-studio-app';

let host: EmbedHost | undefined;
let posted: Array<{ message: any; origin: string; transfer?: any[] }>;
let appWin: any;

beforeEach(() => {
  (window as any).happyDOM.setURL(`${SHELL}/egen/studio`);
  (window as any).getEgenSpaBase = () => '/egen/';
  posted = [];
  appWin = { postMessage: (message: any, origin: string, transfer?: any[]) => posted.push({ message, origin, transfer }) };
});
afterEach(() => {
  host?.destroy();
  host = undefined;
  document.body.replaceChildren();
});

const providers: HostProviders = { locale: { get: () => 'fr' } };

function mount(extra: Partial<Parameters<typeof createEmbedHost>[0]> = {}) {
  host = createEmbedHost({ moduleName: MODULE, src: APP, grants: effectiveGrants(undefined, {}), providers, navigation: { route: 'studio' }, ...extra });
  Object.defineProperty(host.iframe, 'contentWindow', { value: appWin });
  host.mount(document.body);
  return host;
}

function fromApp(data: unknown, o: { origin?: string; source?: unknown } = {}) {
  const ev: any = new Event('message');
  ev.data = data;
  ev.origin = o.origin ?? APP;
  ev.source = 'source' in o ? o.source : appWin;
  window.dispatchEvent(ev);
}
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

describe('iframe', () => {
  it('attributs de sécurité et URL de départ', () => {
    const h = mount();
    expect(h.iframe).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
    expect(h.iframe).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    expect(h.iframe).toHaveAttribute('src', APP);
    expect(document.body.contains(h.iframe)).toBe(true);
  });
  it('refuse une origine « * » ou « null »', () => {
    expect(() => createEmbedHost({ moduleName: MODULE, src: APP, allowedOrigin: '*', grants: {}, providers })).toThrow(/allowedOrigin/);
    expect(() => createEmbedHost({ moduleName: MODULE, src: APP, allowedOrigin: 'null', grants: {}, providers })).toThrow(/allowedOrigin/);
  });
  it('avertit quand le bac à sable est sans effet (même origine)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    createEmbedHost({ moduleName: MODULE, src: `${SHELL}/app`, grants: {}, providers });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
  it('destroy retire l’iframe', () => {
    const h = mount();
    h.destroy();
    expect(document.body.contains(h.iframe)).toBe(false);
  });
});

describe('protocole 2', () => {
  it('load → hello (origine cible explicite) ; connect → port transféré', async () => {
    const h = mount();
    h.iframe.dispatchEvent(new Event('load'));
    const hello = posted.find((p) => p.message.message?.kind === 'hello')!;
    expect(hello.origin).toBe(APP);
    expect(hello.message).toMatchObject({ egen: 2, moduleName: MODULE });
    fromApp({ egen: 2, moduleName: MODULE, message: { kind: 'connect', nonce: hello.message.message.nonce, protocol: 2, requested: [{ id: 'locale', version: 1 }] } });
    const port = posted.find((p) => p.message.message?.kind === 'port')!;
    expect(port.transfer).toHaveLength(1);
    expect(port.message.message.granted.map((g: any) => g.id)).toEqual(['locale']);
    expect(h.connection.connected).toBe(true);
  });

  it('ignore une autre origine ou une autre source', () => {
    const h = mount();
    h.iframe.dispatchEvent(new Event('load'));
    const nonce = posted.find((p) => p.message.message?.kind === 'hello')!.message.message.nonce;
    const connect = { egen: 2, moduleName: MODULE, message: { kind: 'connect', nonce, protocol: 2, requested: [] } };
    fromApp(connect, { origin: 'https://evil.exemple.org' });
    fromApp(connect, { source: {} });
    expect(h.connection.connected).toBe(false);
    expect(posted.some((p) => p.message.message?.kind === 'port')).toBe(false);
  });

  it('canLeave : vrai si non connecté', async () => {
    expect(await mount().canLeave()).toBe(true);
  });

  it('bout en bout avec le vrai client : retour du navigateur → goto, rapport de page → URL du Core', async () => {
    const clientWin = new EventTarget();
    const h = mount();
    // relie la fenêtre de l'app (client SDK) à l'hôte : app → hôte via fromApp, hôte → app via événements
    appWin.postMessage = (message: any, _origin: string, transfer?: any[]) => {
      const ev: any = new Event('message');
      ev.data = message;
      ev.origin = SHELL;
      ev.source = parentWin;
      ev.ports = transfer ?? [];
      queueMicrotask(() => clientWin.dispatchEvent(ev));
    };
    const parentWin: any = { postMessage: (message: any) => queueMicrotask(() => fromApp(message)) };
    h.iframe.dispatchEvent(new Event('load')); // hello envoyé AVANT que l'app n'écoute : la sonde (probe) le fait renvoyer
    const client = await connectToEgen({ moduleName: MODULE, hostOrigins: [SHELL], window: clientWin as any, host: parentWin, capabilities: ['navigation'], timeoutMs: 500 });
    await tick();
    expect(client.connected).toBe(true);
    const gotos: any[] = [];
    await client.navigation.onGoto((m) => gotos.push(m));
    window.history.pushState({}, '', '/egen/studio/themes/1?x=1');
    window.dispatchEvent(new Event('popstate'));
    await tick();
    expect(gotos).toEqual([{ path: '/themes/1?x=1', seq: 1 }]);
    await client.navigation.report('/themes/2', { title: 'Thème 2' });
    expect(window.location.pathname).toBe('/egen/studio/themes/2');
    expect(h.iframe.title).toBe('Thème 2');
    client.close();
  });
});

describe('contrat « page introuvable » (navigation.notFound)', () => {
  async function connected(onNotFound?: (info: { path: string | null }) => void) {
    const clientWin = new EventTarget();
    const h = mount({ onNotFound });
    appWin.postMessage = (message: any, _origin: string, transfer?: any[]) => {
      const ev: any = new Event('message');
      ev.data = message;
      ev.origin = SHELL;
      ev.source = parentWin;
      ev.ports = transfer ?? [];
      queueMicrotask(() => clientWin.dispatchEvent(ev));
    };
    const parentWin: any = { postMessage: (message: any) => queueMicrotask(() => fromApp(message)) };
    h.iframe.dispatchEvent(new Event('load'));
    const client = await connectToEgen({ moduleName: MODULE, hostOrigins: [SHELL], window: clientWin as any, host: parentWin, capabilities: ['navigation'], timeoutMs: 500 });
    await tick();
    expect(client.connected).toBe(true);
    return client;
  }

  it('bout en bout : l’app signale une page introuvable, le Shell reçoit le chemin assaini', async () => {
    const onNotFound = vi.fn();
    const client = await connected(onNotFound);
    await client.navigation.notFound('/themes/inconnu?token=secret&a=1');
    expect(onNotFound).toHaveBeenCalledWith({ path: '/themes/inconnu?a=1' }); // jamais de paramètre sensible
    await client.navigation.notFound();
    expect(onNotFound).toHaveBeenLastCalledWith({ path: null }); // page courante
    client.close();
  });

  it('sans callback : l’appel est accepté et sans effet (jamais d’erreur pour l’app)', async () => {
    const client = await connected(undefined);
    await expect(client.navigation.notFound('/x')).resolves.toBeUndefined();
    client.close();
  });

  it('un chemin non interne est rejeté avant d’atteindre le Shell', async () => {
    const onNotFound = vi.fn();
    const client = await connected(onNotFound);
    await expect(client.navigation.notFound('//evil.example')).rejects.toMatchObject({ code: 'INVALID_ARGS' });
    expect(onNotFound).not.toHaveBeenCalled();
    client.close();
  });
});

describe('navigation dont la page est dans la query-string (routeur de Penpot : `/?screen=workspace&file-id=…`)', () => {
  const PENPOT = 'https://penpot.exemple.org';
  const PAGE = '/?screen=workspace&team-id=t1&file-id=f1&page-id=p1';

  function mountPenpot(coreUrl: string) {
    (window as any).happyDOM.setURL(`${SHELL}${coreUrl}`);
    return mount({ src: PENPOT, allowedOrigin: PENPOT, navigation: { route: 'penpot', mode: 'history' } });
  }

  /** `loadBeforeConnect: false` = app lourde : son client se connecte (script d'embarquement exécuté tôt) AVANT l'événement `load`. */
  async function connectClient(h: EmbedHost, { loadBeforeConnect = true } = {}) {
    const clientWin = new EventTarget();
    appWin.postMessage = (message: any, _origin: string, transfer?: any[]) => {
      const ev: any = new Event('message');
      ev.data = message;
      ev.origin = SHELL;
      ev.source = parentWin;
      ev.ports = transfer ?? [];
      queueMicrotask(() => clientWin.dispatchEvent(ev));
    };
    const parentWin: any = { postMessage: (message: any) => queueMicrotask(() => fromApp(message, { origin: PENPOT })) };
    if (loadBeforeConnect) h.iframe.dispatchEvent(new Event('load'));
    const client = await connectToEgen({ moduleName: MODULE, hostOrigins: [SHELL], window: clientWin as any, host: parentWin, capabilities: ['navigation'], timeoutMs: 500 });
    await tick();
    expect(client.connected).toBe(true);
    return client;
  }

  it('ouverture sur une URL du Core : la query-string est reportée dans l’iframe (lien partagé, actualisation)', () => {
    const h = mountPenpot(`/egen/penpot/?screen=workspace&team-id=t1&file-id=f1&page-id=p1`);
    expect(h.iframe).toHaveAttribute('src', `${PENPOT}${PAGE}`);
  });

  it('page annoncée par l’app : une page qui ne diffère QUE par la query met l’URL du Core à jour', async () => {
    const h = mountPenpot('/egen/penpot');
    const client = await connectClient(h);
    await client.navigation.report('/?screen=dashboard-projects&team-id=t1');
    expect(window.location.pathname).toBe('/egen/penpot/');
    expect(window.location.search).toBe('?screen=dashboard-projects&team-id=t1');
    await client.navigation.report(PAGE);
    expect(window.location.search).toBe('?screen=workspace&team-id=t1&file-id=f1&page-id=p1');
    await client.navigation.report('/?screen=workspace&team-id=t1&file-id=f2&page-id=p9'); // même écran, autre fichier
    expect(window.location.search).toBe('?screen=workspace&team-id=t1&file-id=f2&page-id=p9');
    client.close();
  });

  it('la même page annoncée deux fois n’ajoute qu’une entrée à l’historique du Core', async () => {
    const h = mountPenpot('/egen/penpot');
    const client = await connectClient(h);
    const before = window.history.length;
    await client.navigation.report(PAGE);
    await client.navigation.report(PAGE);
    expect(window.history.length).toBe(before + 1);
    client.close();
  });

  it('retour/avance du Core : le goto porte la query complète, avec le chemin de base', async () => {
    const h = mountPenpot('/egen/penpot');
    const client = await connectClient(h);
    const gotos: any[] = [];
    await client.navigation.onGoto((m) => gotos.push(m.path));
    window.history.pushState({}, '', '/egen/penpot/?screen=workspace&team-id=t1&file-id=f1&page-id=p1');
    window.dispatchEvent(new Event('popstate'));
    window.history.pushState({}, '', '/egen/penpot');
    window.dispatchEvent(new Event('popstate'));
    await tick();
    expect(gotos).toEqual([PAGE, '/']);
    client.close();
  });

  it('les paramètres sensibles ne sont jamais recopiés, les autres paramètres de Penpot si', async () => {
    const h = mountPenpot('/egen/penpot');
    const client = await connectClient(h);
    await client.navigation.report('/?screen=auth-verify-token&token=SECRET&team-id=t1');
    expect(window.location.search).toBe('?screen=auth-verify-token&team-id=t1');
    expect(window.location.href).not.toContain('SECRET');
    client.close();
  });

  it('app lourde (Penpot) : `load` arrive APRÈS la connexion — les pages annoncées par l’app atteignent toujours l’URL du Core', async () => {
    const h = mountPenpot('/egen/penpot');
    const client = await connectClient(h, { loadBeforeConnect: false });
    h.iframe.dispatchEvent(new Event('load')); // plusieurs secondes plus tard, une fois toute l'app chargée
    await tick();
    expect(h.connection.connected).toBe(true);
    await client.navigation.report(PAGE);
    expect(window.location.search).toBe('?screen=workspace&team-id=t1&file-id=f1&page-id=p1');
    await client.navigation.report('/?screen=workspace&team-id=t1&file-id=f1&page-id=p2'); // changement de page dans Penpot
    expect(window.location.search).toBe('?screen=workspace&team-id=t1&file-id=f1&page-id=p2');
    client.close();
  });

  it('app lourde : après `load`, le Core → app passe encore par `goto` (pas de rechargement de l’iframe)', async () => {
    const h = mountPenpot('/egen/penpot');
    const client = await connectClient(h, { loadBeforeConnect: false });
    h.iframe.dispatchEvent(new Event('load'));
    await tick();
    const src = h.iframe.getAttribute('src') ?? '';
    const gotos: any[] = [];
    await client.navigation.onGoto((m) => gotos.push(m.path));
    window.history.pushState({}, '', '/egen/penpot/?screen=workspace&team-id=t1&file-id=f1&page-id=p1');
    window.dispatchEvent(new Event('popstate'));
    await tick();
    expect(gotos).toEqual([PAGE]);
    expect(h.iframe).toHaveAttribute('src', src);
    client.close();
  });

  it('app rapide : `load` AVANT la connexion — même résultat que pour l’app lourde', async () => {
    const h = mountPenpot('/egen/penpot');
    const client = await connectClient(h, { loadBeforeConnect: true });
    h.iframe.dispatchEvent(new Event('load')); // un second `load` (rechargement sans SDK, etc.) ne change rien non plus
    await tick();
    expect(h.connection.connected).toBe(true);
    await client.navigation.report(PAGE);
    expect(window.location.search).toBe('?screen=workspace&team-id=t1&file-id=f1&page-id=p1');
    client.close();
  });

  it('une URL de Penpot longue (identifiants UUID, plusieurs paramètres) reste acceptée', async () => {
    const h = mountPenpot('/egen/penpot');
    const client = await connectClient(h);
    const uuid = (n: string) => `${n}6f5fdd5-1a78-818e-8008-fb9491a8867f`;
    const page = `/?screen=workspace&team-id=${uuid('16e')}&file-id=${uuid('e86')}&page-id=${uuid('0f5')}&board-id=${uuid('abc')}&layout=layers&share-id=${uuid('def')}`;
    await client.navigation.report(page);
    expect(window.location.search).toBe(page.slice(1));
    client.close();
  });
});

describe('diagnostics de la poignée de main (jamais d’échec muet)', () => {
  const probe = (moduleName: string) => ({ egen: 2, moduleName, message: { kind: 'probe' } });
  const logger = () => ({ warn: vi.fn() });

  it('nom de module différent de celui verrouillé côté Core : avertissement explicite, une seule fois', async () => {
    const log = logger();
    mount({ logger: log });
    fromApp(probe('@civitas/ancien-nom'));
    fromApp(probe('@civitas/ancien-nom'));
    await tick();
    expect(log.warn).toHaveBeenCalledTimes(1);
    const message = log.warn.mock.calls[0][0] as string;
    expect(message).toContain('@civitas/ancien-nom');
    expect(message).toContain(MODULE);
    expect(message).toContain('yarn external:sync');
    expect(posted).toHaveLength(0); // aucune réponse : le comportement de sécurité est inchangé
  });

  it('un autre nom fautif produit son propre avertissement', async () => {
    const log = logger();
    mount({ logger: log });
    fromApp(probe('a'));
    fromApp(probe('b'));
    await tick();
    expect(log.warn).toHaveBeenCalledTimes(2);
  });

  it('origine de l’iframe différente de celle attendue : avertissement qui nomme les deux origines', async () => {
    const log = logger();
    mount({ logger: log });
    fromApp(probe(MODULE), { origin: 'http://127.0.0.1:9001' });
    await tick();
    expect(log.warn).toHaveBeenCalledTimes(1);
    const message = log.warn.mock.calls[0][0] as string;
    expect(message).toContain('http://127.0.0.1:9001');
    expect(message).toContain(APP);
    expect(posted).toHaveLength(0);
  });

  it('nom et origine corrects : aucun avertissement, la poignée de main se fait', async () => {
    const log = logger();
    mount({ logger: log });
    fromApp(probe(MODULE));
    await tick();
    expect(log.warn).not.toHaveBeenCalled();
    expect(posted.length).toBeGreaterThan(0); // hello renvoyé
  });

  it('une autre fenêtre ou un message qui n’est pas du protocole : ignoré sans bruit', async () => {
    const log = logger();
    mount({ logger: log });
    fromApp(probe('x'), { source: {} }); // pas notre iframe
    fromApp({ message: 'bonjour' }, { origin: 'https://autre.exemple.org' }); // pas du protocole
    fromApp('texte');
    await tick();
    expect(log.warn).not.toHaveBeenCalled();
  });
});

describe('protocole 1 retiré (voie unique)', () => {
  it('un ancien message `{ egen: 1 }` est ignoré : aucune réponse, aucune navigation, aucune mise à jour du Core', async () => {
    const onNavigate = vi.fn();
    const h = mount({ onNavigate });
    const before = window.location.href;
    fromApp({ egen: 1, moduleName: MODULE, message: { kind: 'ready' } });
    fromApp({ egen: 1, moduleName: MODULE, message: { kind: 'location', path: '/themes/7' } });
    fromApp({ egen: 1, moduleName: MODULE, message: { kind: 'navigate', to: '/dashboard' } });
    fromApp({ egen: 1, moduleName: MODULE, message: { kind: 'resize', height: 733 } });
    await tick();
    expect(posted).toHaveLength(0);
    expect(onNavigate).not.toHaveBeenCalled();
    expect(window.location.href).toBe(before);
    expect(h.iframe).not.toHaveStyle({ height: '733px' });
  });

  it('la poignée de main ne propose que le protocole 2', async () => {
    const h = mount();
    h.connection.hello();
    const hello = posted.find((p) => p.message?.message?.kind === 'hello');
    expect(hello?.message.message.protocols).toEqual([2]);
  });
});

describe('droits d’iframe négociés (sandbox / allow)', () => {
  it('étendent le socle sans jamais le réduire, et posent l’attribut allow', () => {
    const h = mount({ iframe: { sandbox: ['allow-downloads', 'allow-modals', 'allow-popups-to-escape-sandbox'], allow: ['clipboard-read', 'clipboard-write', 'fullscreen'] } });
    expect(h.iframe).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-downloads allow-modals allow-popups-to-escape-sandbox');
    expect(h.iframe).toHaveAttribute('allow', 'clipboard-read; clipboard-write; fullscreen');
  });

  it('sans droits négociés : socle seul, pas d’attribut allow', () => {
    const h = mount({ iframe: { sandbox: [], allow: [] } });
    expect(h.iframe).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
    expect(h.iframe).not.toHaveAttribute('allow');
  });

  it('garde de l’hôte : jetons hors liste blanche et doublons écartés (jamais d’auto-octroi, jamais de top-navigation)', () => {
    const h = mount({ iframe: { sandbox: ['allow-top-navigation', 'allow-downloads', 'allow-downloads', 'allow-popups'], allow: ['usb', 'fullscreen', 'fullscreen'] } });
    const sandbox = h.iframe.getAttribute('sandbox')!;
    expect(sandbox).toBe('allow-scripts allow-same-origin allow-forms allow-popups allow-downloads');
    expect(sandbox).not.toMatch(/top-navigation/);
    expect(h.iframe).toHaveAttribute('allow', 'fullscreen');
  });

  it('le calcul demandé ∩ approuvé du protocole alimente l’hôte', () => {
    const rights = effectiveIframe({ sandbox: ['allow-downloads', 'allow-modals'], allow: ['clipboard-write', 'camera'] }, { sandbox: ['allow-downloads'], allow: ['clipboard-write', 'fullscreen'] });
    const h = mount({ iframe: rights });
    expect(h.iframe).toHaveAttribute('sandbox', expect.stringContaining('allow-downloads'));
    expect(h.iframe.getAttribute('sandbox')).not.toContain('allow-modals');
    expect(h.iframe).toHaveAttribute('allow', 'clipboard-write');
  });

  it('l’avertissement « bac à sable sans effet » reste actif avec des droits négociés', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    createEmbedHost({ moduleName: MODULE, src: `${SHELL}/app`, grants: {}, providers, iframe: { sandbox: ['allow-downloads'] } });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('origine', () => {
  it('messages d’une autre origine ignorés', async () => {
    mount();
    fromApp({ egen: 2, moduleName: MODULE, message: { kind: 'probe' } }, { origin: 'https://evil.exemple.org' });
    await tick();
    expect(posted).toHaveLength(0);
  });
});

describe('auth.silentSso', () => {
  const probes = () => [...document.body.querySelectorAll('iframe')].filter((f) => f !== host?.iframe);

  it('sonde OIDC silencieuse : iframe cachée sur l’origine de l’app', () => {
    mount({ silentSso: '/oauth/openid/login?prompt=none' });
    expect(probes()).toHaveLength(1);
    const probe = probes()[0]!;
    expect(probe.getAttribute('aria-hidden')).toBe('true');
    expect(probe.src).toBe(`${APP}/oauth/openid/login?prompt=none`);
  });

  it('recharge l’app à chaque document de la chaîne (page relais incluse)', () => {
    const h = mount({ silentSso: '/oauth/login?prompt=none' });
    const reloads: string[] = [];
    const original = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'src')!.set!;
    const spy = vi.spyOn(HTMLIFrameElement.prototype, 'src', 'set').mockImplementation(function (this: HTMLIFrameElement, v: string) {
      if (this === h.iframe) reloads.push(v);
      original.call(this, v);
    });
    const probe = probes()[0]!;
    // chaîne en deux documents : page relais puis fin OIDC
    probe.dispatchEvent(new Event('load'));
    probe.dispatchEvent(new Event('load'));
    spy.mockRestore();
    expect(reloads).toHaveLength(2);
    expect(reloads.every((v) => v === APP)).toBe(true);
  });

  it('rejoue deux reloads de rattrapage après la fin de chaîne', () => {
    vi.useFakeTimers();
    try {
      const h = mount({ silentSso: '/oauth/login?prompt=none' });
      const reloads: string[] = [];
      const original = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'src')!.set!;
      const spy = vi.spyOn(HTMLIFrameElement.prototype, 'src', 'set').mockImplementation(function (this: HTMLIFrameElement, v: string) {
        if (this === h.iframe) reloads.push(v);
        original.call(this, v);
      });
      probes()[0]!.dispatchEvent(new Event('load'));
      expect(reloads).toHaveLength(1);
      vi.advanceTimersByTime(1_500);
      expect(reloads).toHaveLength(2);
      vi.advanceTimersByTime(700);
      expect(reloads).toHaveLength(3);
      vi.advanceTimersByTime(5_000);
      expect(reloads).toHaveLength(3);
      spy.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignore une URL hors origine de l’app', () => {
    mount({ silentSso: 'https://evil.example/x' });
    expect(probes()).toHaveLength(0);
  });

  it('sans déclaration : aucune sonde', () => {
    mount();
    expect(probes()).toHaveLength(0);
  });
});
