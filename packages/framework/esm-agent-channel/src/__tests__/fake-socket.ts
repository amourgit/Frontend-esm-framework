import type { Envelope } from '@egen-civitas/esm-agent-protocol';
import type { WebSocketConstructorLike, WebSocketLike } from '../agent-channel.js';

/* ───────── Faux socket en mémoire : aucun réseau, aucune minuterie propre ───────── */

export class FakeSocket implements WebSocketLike {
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

export const Ctor = FakeSocket as unknown as WebSocketConstructorLike;
export const last = (): FakeSocket => FakeSocket.instances[FakeSocket.instances.length - 1];

export const envelope = (
  type: string,
  payload: unknown = {},
  over: Partial<Envelope<unknown>> = {},
): Envelope<unknown> => ({
  v: 1,
  id: 'm-1',
  type,
  ts: 1,
  payload,
  ...over,
});
