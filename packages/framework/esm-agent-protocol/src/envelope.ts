/**
 * Enveloppe commune de tous les messages du canal `egen-agent.v1`.
 *
 * Forme normative : `Envelope<T> = { v, id, type, ts, replyTo?, payload }`
 * (document des phases, étape F1.1). Le catalogue typé des messages
 * (`session.hello`, `tool.call`, …) est défini à l'étape F1.2.
 */
export interface Envelope<T> {
  /** Version du protocole (1 pour `egen-agent.v1`). */
  v: number;
  /** Identifiant unique du message. */
  id: string;
  /** Type du message (ex. `tool.call`). */
  type: string;
  /** Horodatage d'émission, en millisecondes depuis l'epoch (même format que l'enveloppe du canal existant). */
  ts: number;
  /** `id` du message auquel celui-ci répond. */
  replyTo?: string;
  payload: T;
}
