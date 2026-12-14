import { describe, expect, it } from 'vitest';
import {
  CHANNEL_SUBPROTOCOL,
  MAX_TICKET_LENGTH,
  TICKET_SUBPROTOCOL_PREFIX,
  isValidChannelTicket,
} from './channel-auth.js';

describe('authentification du canal : contrat', () => {
  it('accepte les tickets base64url et les jetons à points', () => {
    for (const ticket of ['abc', 'aB3_-~.x', 'eyJh.eyJi.c2ln', 'x'.repeat(MAX_TICKET_LENGTH)]) {
      expect(isValidChannelTicket(ticket)).toBe(true);
    }
  });

  it('refuse ce qui ne tient pas dans un sous-protocole', () => {
    for (const value of ['', 'a b', 'a,b', 'a/b', 'a=b', 'é', 'x'.repeat(MAX_TICKET_LENGTH + 1), 3, undefined]) {
      expect(isValidChannelTicket(value)).toBe(false);
    }
  });

  it('les deux sous-protocoles ne se confondent pas', () => {
    expect(CHANNEL_SUBPROTOCOL.startsWith(TICKET_SUBPROTOCOL_PREFIX)).toBe(false);
  });
});
