/**
 * Paramètres de requête jamais recopiés dans l'URL du Shell (jetons, codes OAuth…), comparaison insensible à la casse.
 * Source unique : l'hôte les retire des adresses, le manifeste refuse qu'un intent les déclare comme paramètres de requête.
 */
export const DEFAULT_SENSITIVE_PARAMS: readonly string[] = [
  'token',
  'access_token',
  'id_token',
  'refresh_token',
  'code',
  'state',
  'password',
  'secret',
  'otp',
  'session',
  'sessionid',
  'auth',
  'key',
  'api_key',
  'apikey',
];

/** `name` est-il sensible (liste par défaut + paramètres supplémentaires déclarés par l'app) ? */
export function isSensitiveParam(name: string, extra: readonly string[] = []): boolean {
  const n = name.toLowerCase();
  return [...DEFAULT_SENSITIVE_PARAMS, ...extra].some((p) => p.toLowerCase() === n);
}
