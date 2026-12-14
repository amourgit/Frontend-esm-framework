/**
 * Contrat de l'authentification à l'ouverture du canal (étape F2.3), partagé par le client, le
 * simulateur et le backend.
 *
 * Deux modes :
 *  - **cookie de session** (web) : le navigateur envoie ses cookies de lui-même ; rien à ajouter ;
 *  - **ticket à usage unique** (natif) : présenté comme **sous-protocole** WebSocket. Il ne figure
 *    ainsi ni dans l'adresse (qui finit dans les journaux des intermédiaires), ni dans un message.
 *
 * En mode ticket, le client propose deux sous-protocoles : {@link CHANNEL_SUBPROTOCOL} puis
 * {@link TICKET_SUBPROTOCOL_PREFIX} suivi du ticket. Le serveur **retient le premier** et ne
 * renvoie **jamais** celui qui porte le ticket. Un ticket absent, inconnu, expiré ou déjà utilisé
 * ferme la connexion avec le code {@link POLICY_VIOLATION_CLOSE_CODE}.
 */

/** Sous-protocole WebSocket que le serveur retient. */
export const CHANNEL_SUBPROTOCOL = 'egen-agent.v1';

/** Préfixe du sous-protocole qui porte le ticket. */
export const TICKET_SUBPROTOCOL_PREFIX = 'egen-agent.ticket.';

/** Longueur maximale d'un ticket. */
export const MAX_TICKET_LENGTH = 4096;

/** Code de fermeture d'un refus d'accès (RFC 6455, violation de politique). */
export const POLICY_VIOLATION_CLOSE_CODE = 1008;

/**
 * Vrai si la valeur peut être un ticket : caractères admis dans un sous-protocole et sans
 * ambiguïté (lettres, chiffres, `.`, `_`, `~`, `-` ; l'encodage base64url et les jetons JWS
 * conviennent), longueur bornée.
 */
export function isValidChannelTicket(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_TICKET_LENGTH && /^[A-Za-z0-9._~-]+$/.test(value);
}
