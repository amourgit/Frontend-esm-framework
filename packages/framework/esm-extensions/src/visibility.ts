/** @module @category Extension */
// =============================================================================
//  PIPELINE DE VISIBILITÉ — neutre : le framework ne connaît aucune notion d'organisation.
//
//  Un consommateur enregistre des politiques ; une contribution (extension, page, modal) n'est montée que si TOUTES
//  l'acceptent. C'est le contexte placé au-dessus de tous les autres : il s'applique avant l'affichage, pour toutes les
//  apps, sans code dans les apps. La visibilité n'est pas une sécurité (les droits réels sont côté serveur).
// =============================================================================

export type ContributionKind = 'extension' | 'page' | 'modal';

export interface Contribution {
  kind: ContributionKind;
  name: string;
  moduleName: string;
  slotName?: string;
  meta?: Readonly<Record<string, unknown>>;
}

export interface VisibilityPolicy {
  /** Identifiant unique : réenregistrer le même nom remplace la politique. */
  name: string;
  /** Les priorités les plus hautes sont évaluées en premier. Défaut : 0. */
  priority?: number;
  isVisible(contribution: Contribution): boolean;
  /** Si la politique lève une exception : `hide` (défaut) masque la contribution, `show` la laisse passer. */
  onError?: 'hide' | 'show';
}

export interface VisibilityVerdict {
  visible: boolean;
  /** Noms des politiques qui refusent. */
  hiddenBy: string[];
}

const policies = new Map<string, VisibilityPolicy>();
const known = new Map<string, Contribution>();
const knownListeners = new Set<() => void>();
const listeners = new Set<() => void>();
const reported = new Set<string>();

const ordered = (): VisibilityPolicy[] =>
  Array.from(policies.values()).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));

function accepts(policy: VisibilityPolicy, contribution: Contribution): boolean {
  try {
    return policy.isVisible(contribution) !== false;
  } catch (error) {
    const key = `${policy.name}|${contribution.moduleName}|${contribution.name}`;
    if (!reported.has(key)) {
      reported.add(key);
      console.error(`Visibility policy "${policy.name}" failed for "${contribution.name}"`, error);
    }
    return policy.onError === 'show';
  }
}

/** Signale que le résultat des politiques a pu changer : tout ce qui est monté est recalculé. */
export function invalidateVisibility(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      console.error('Visibility listener failed', error);
    }
  });
}

export function subscribeVisibility(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Enregistre (ou remplace) une politique ; retourne sa désinscription. */
export function registerVisibilityPolicy(policy: VisibilityPolicy): () => void {
  policies.set(policy.name, policy);
  invalidateVisibility();
  return () => {
    if (policies.get(policy.name) !== policy) return;
    policies.delete(policy.name);
    invalidateVisibility();
  };
}

/**
 * Inventaire : le framework retient chaque contribution qu'il connaît (app enregistrée ou évaluée), visible ou non, pour que
 * une administration puisse les lister et les placer. Une extension attachée à plusieurs slots n'apparaît qu'une fois.
 */
export function noteContribution(contribution: Contribution): void {
  const key = `${contribution.kind}|${contribution.moduleName}|${contribution.name}`;
  if (known.has(key)) return;
  known.set(key, contribution);
  knownListeners.forEach((listener) => listener());
}

export function getKnownContributions(): Contribution[] {
  return Array.from(known.values());
}

export function subscribeContributions(listener: () => void): () => void {
  knownListeners.add(listener);
  return () => {
    knownListeners.delete(listener);
  };
}

export function isContributionVisible(contribution: Contribution): boolean {
  noteContribution(contribution);
  return ordered().every((policy) => accepts(policy, contribution));
}

/** Diagnostic : quelles politiques masquent cette contribution ? */
export function explainVisibility(contribution: Contribution): VisibilityVerdict {
  const hiddenBy = ordered()
    .filter((policy) => !accepts(policy, contribution))
    .map((policy) => policy.name);
  return { visible: hiddenBy.length === 0, hiddenBy };
}
