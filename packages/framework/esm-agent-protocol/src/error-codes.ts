/**
 * Codes d'erreur consolidés du protocole `egen-agent.v1`.
 *
 * Source normative : annexe E du document d'architecture « L'agent qui agit dans l'interface »
 * (dépôt Core). Une copie verbatim de la table se trouve dans `__fixtures__/annexe-e-codes.md` ;
 * `error-codes.test.ts` la compare à `ERROR_CODES`, ligne à ligne.
 */

/** Composant qui produit le code. */
export type ErrorOrigin =
  'Gateway' | 'Connecteur' | 'Agent' | 'Interaction Runtime' | 'Canal' | 'Hôte' | 'Rejeu' | 'Runtime Providers';

/**
 * Un nouvel essai a-t-il un sens ?
 * - `no`          : non (la colonne « Nouvel essai ? » commence par « Non »).
 * - `yes`         : oui (elle commence par « Oui »).
 * - `conditional` : seulement après une condition (décision, accord, reconnexion, observation…) :
 *                   le texte exact est dans `retry`.
 */
export type Retryability = 'no' | 'yes' | 'conditional';

export interface ErrorCodeDefinition {
  /** Qui produit ce code (une ou plusieurs origines). */
  origin: readonly ErrorOrigin[];
  /** Ce que le code signifie. */
  meaning: string;
  /** Texte de la colonne « Nouvel essai ? » de l'annexe E (sans mise en forme). */
  retry: string;
  retryable: Retryability;
}

export const ERROR_CODES = {
  RUN_STATE_INVALID: {
    origin: ['Gateway'],
    meaning: "Le run n'accepte pas d'action dans cet état.",
    retry: 'Non',
    retryable: 'no',
  },
  CAPABILITY_UNKNOWN: {
    origin: ['Gateway'],
    meaning: 'Capacité absente du catalogue.',
    retry: 'Non',
    retryable: 'no',
  },
  PERMISSION_DENIED: {
    origin: ['Gateway', 'Connecteur'],
    meaning: 'Droit insuffisant.',
    retry: 'Non (jamais de contournement)',
    retryable: 'no',
  },
  MODE_VIOLATION: {
    origin: ['Gateway'],
    meaning: "Plan non conforme au mode de l'action.",
    retry: 'Non',
    retryable: 'no',
  },
  NOT_POSSIBLE_VISUALLY: {
    origin: ['Agent'],
    meaning: 'Action visuelle impossible en mode visuel strict.',
    retry: "Après décision de l'utilisateur",
    retryable: 'conditional',
  },
  APPROVAL_DENIED: {
    origin: ['Gateway'],
    meaning: "L'utilisateur a refusé.",
    retry: 'Non',
    retryable: 'no',
  },
  APPROVAL_EXPIRED: {
    origin: ['Gateway'],
    meaning: 'Accord non donné à temps.',
    retry: 'Après nouvel accord',
    retryable: 'conditional',
  },
  BUDGET_EXCEEDED: {
    origin: ['Gateway'],
    meaning: 'Budget du run dépassé.',
    retry: "Après décision de l'utilisateur",
    retryable: 'conditional',
  },
  RATE_LIMITED: {
    origin: ['Gateway', 'Interaction Runtime'],
    meaning: 'Débit excessif.',
    retry: 'Oui, plus lentement',
    retryable: 'yes',
  },
  DUPLICATE_ACTION: {
    origin: ['Gateway'],
    meaning: 'Écriture déjà appliquée.',
    retry: 'Non',
    retryable: 'no',
  },
  JOURNAL_UNAVAILABLE: {
    origin: ['Gateway'],
    meaning: 'Annonce impossible.',
    retry: 'Oui',
    retryable: 'yes',
  },
  SESSION_REQUIRED: {
    origin: ['Gateway'],
    meaning: 'Aucun navigateur connecté.',
    retry: 'Après connexion',
    retryable: 'conditional',
  },
  SESSION_LOST: {
    origin: ['Canal', 'Hôte'],
    meaning: 'Navigateur ou iframe disparus.',
    retry: 'Après reconnexion',
    retryable: 'conditional',
  },
  FRAME_GONE: {
    origin: ['Canal', 'Hôte'],
    meaning: 'Navigateur ou iframe disparus.',
    retry: 'Après reconnexion',
    retryable: 'conditional',
  },
  TARGET_NOT_FOUND: {
    origin: ['Interaction Runtime'],
    meaning: 'Cible introuvable après stabilisation.',
    retry: 'Selon le mode (bascule ou information)',
    retryable: 'conditional',
  },
  AMBIGUOUS_TARGET: {
    origin: ['Interaction Runtime'],
    meaning: 'Plusieurs cibles.',
    retry: 'Oui, après précision',
    retryable: 'yes',
  },
  NOT_INTERACTABLE: {
    origin: ['Interaction Runtime'],
    meaning: 'Cible présente mais non actionnable.',
    retry: 'Selon la cause',
    retryable: 'conditional',
  },
  STALE_REF: {
    origin: ['Interaction Runtime'],
    meaning: 'Écran changé.',
    retry: 'Oui, après relecture',
    retryable: 'yes',
  },
  TIMEOUT: {
    origin: ['Interaction Runtime', 'Connecteur'],
    meaning: 'Délai dépassé.',
    retry: "Observer d'abord",
    retryable: 'conditional',
  },
  NAVIGATION_BLOCKED: {
    origin: ['Interaction Runtime'],
    meaning: 'Navigation interdite.',
    retry: 'Non',
    retryable: 'no',
  },
  SENSITIVE_FIELD: {
    origin: ['Interaction Runtime'],
    meaning: 'Champ secret.',
    retry: "Non (l'utilisateur saisit)",
    retryable: 'no',
  },
  FORBIDDEN_ZONE: {
    origin: ['Interaction Runtime'],
    meaning: "Zone interdite à l'agent.",
    retry: 'Non',
    retryable: 'no',
  },
  FILE_NOT_ALLOWED: {
    origin: ['Interaction Runtime'],
    meaning: 'Fichier hors stockage de la plateforme.',
    retry: 'Non',
    retryable: 'no',
  },
  IFRAME_NOT_COOPERATIVE: {
    origin: ['Hôte'],
    meaning: 'Iframe sans SDK.',
    retry: 'Non',
    retryable: 'no',
  },
  IFRAME_NOT_READY: {
    origin: ['Hôte'],
    meaning: 'Iframe pas prête.',
    retry: 'Oui',
    retryable: 'yes',
  },
  USER_INTERRUPTED: {
    origin: ['Interaction Runtime'],
    meaning: "L'utilisateur a repris la main.",
    retry: 'Après reprise',
    retryable: 'conditional',
  },
  UNSIGNED_CALL: {
    origin: ['Canal'],
    meaning: 'Ordre non signé ou invalide.',
    retry: 'Non (alerte)',
    retryable: 'no',
  },
  UI_CHANGED: {
    origin: ['Rejeu'],
    meaning: "L'interface ne correspond plus au script.",
    retry: 'Réparation encadrée',
    retryable: 'conditional',
  },
  VERIFICATION_FAILED: {
    origin: ['Agent'],
    meaning: 'Résultat attendu non observé.',
    retry: 'Avec précaution (§12.6)',
    retryable: 'conditional',
  },
  CONNECTOR_NOT_FOUND: {
    origin: ['Runtime Providers'],
    meaning: 'Aucun connecteur.',
    retry: 'Non',
    retryable: 'no',
  },
  PROVIDER_UNAVAILABLE: {
    origin: ['Runtime Providers'],
    meaning: 'Service injoignable.',
    retry: 'Oui',
    retryable: 'yes',
  },
  PROVIDER_TIMEOUT: {
    origin: ['Runtime Providers'],
    meaning: 'Délai dépassé.',
    retry: "Observer d'abord",
    retryable: 'conditional',
  },
  PROVIDER_FAILED: {
    origin: ['Runtime Providers'],
    meaning: 'Échec métier.',
    retry: 'Selon le message',
    retryable: 'conditional',
  },
  INPUT_INVALID: {
    origin: ['Runtime Providers', 'Gateway'],
    meaning: 'Paramètres invalides.',
    retry: 'Oui, après correction',
    retryable: 'yes',
  },
} as const satisfies Record<string, ErrorCodeDefinition>;

/** Union de tous les codes d'erreur de l'annexe E. */
export type ErrorCode = keyof typeof ERROR_CODES;
