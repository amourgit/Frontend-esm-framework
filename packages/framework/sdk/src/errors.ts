import { EmbedError, type ErrorCode } from '@egen-civitas/esm-embed-protocol';

/**
 * Erreur typée du SDK. C'est la MÊME classe que celle du protocole : toute erreur levée par le client
 * embarqué est donc reconnue par `instanceof EgenError` / `isEgenError`.
 * Codes : DENIED, UNKNOWN_CAPABILITY, UNKNOWN_METHOD, INVALID_ARGS, TIMEOUT, RATE_LIMITED, TOO_LARGE, CLOSED, INTERNAL,
 * NOT_FOUND, CANCELLED, QUOTA_EXCEEDED, UNSUPPORTED_IN_MODE.
 */
export { EmbedError as EgenError };
export type EgenErrorCode = ErrorCode;

export function isEgenError(e: unknown, code?: EgenErrorCode): e is EmbedError {
  return e instanceof EmbedError && (code === undefined || e.code === code);
}
