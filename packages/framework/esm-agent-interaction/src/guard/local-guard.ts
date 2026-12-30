/**
 * Garde locale (étape F3.5, architecture §13.8). Même quand le backend a validé, le navigateur
 * revérifie ce qu'il exécute. La garde tient **seule** : elle ne suppose pas que l'élément vienne
 * du résolveur. Elle ne fait que refuser ; des règles d'application peuvent en ajouter, jamais en
 * retirer. Il n'existe aucun outil d'exécution de code.
 */
import { ancestry } from '../actuators/pointer.js';
import type { ActionGuard, GuardRefusal, GuardRequest } from '../actuators/ports.js';
import { destinationsOf, navigationRefusal } from './navigation.js';
import type { NavigationPolicy } from './navigation.js';

export interface LocalGuardOptions {
  document?: Document;
  /** Origines où la navigation est permise en plus de celle de la page. */
  allowedOrigins?: readonly string[];
  /** Gestes permis par fenêtre de temps. 40 par 10 s. */
  maxActions?: number;
  windowMs?: number;
  now?: () => number;
  /** Forme d'un identifiant de fichier du stockage. Par défaut : ni chemin ni adresse. */
  fileIdPattern?: RegExp;
  /** Règles de l'application : elles ne peuvent qu'ajouter des refus. */
  rules?: readonly ActionGuard[];
  /** Pour le journal : jamais le texte, la valeur ni la cible. */
  onRefusal?: (refusal: GuardRefusal & { kind: GuardRequest['kind'] }) => void;
}

export interface LocalGuard extends ActionGuard {
  /** Même règle de navigation que pour un lien, pour l'outil de navigation. */
  checkNavigation(address: string): GuardRefusal | undefined;
}

/** Zones où l'agent n'agit jamais : interdites, commandes de l'utilisateur sur lui, son affichage. */
const OFF_LIMITS = '[data-agent-forbidden], [data-agent-controls], [data-agent-overlay]';
const SECRET_AUTOCOMPLETE = /(^|\s)(current-password|new-password|one-time-code)(\s|$)/i;
const DEFAULT_FILE_ID = /^(?!\.{1,2}$)[A-Za-z0-9._~-]{1,200}$/;
const ACTIVATABLE = 'a, area, button, label, summary, input, select, textarea';

/**
 * Tout ce qu'un geste sur cet élément met en jeu : lui-même, les contrôles qui le contiennent (un
 * bouton dans un lien fait aussi suivre le lien) et le champ que commande une étiquette.
 */
function affectedBy(element: Element): Element[] {
  const affected = new Set<Element>([element, ...ancestry(element).filter((node) => node.matches(ACTIVATABLE))]);
  for (const node of [...affected]) {
    const control = node.tagName.toLowerCase() === 'label' ? (node as HTMLLabelElement).control : null;
    if (control) affected.add(control);
  }
  return [...affected];
}

const isOffLimits = (element: Element): boolean => ancestry(element).some((node) => node.matches(OFF_LIMITS));

function isPasswordField(element: Element): boolean {
  if (element.tagName.toLowerCase() !== 'input') return false;
  if ((element.getAttribute('type') ?? '').toLowerCase() === 'password') return true;
  // Un mot de passe « affiché » passe en texte : son rôle reste dit par `autocomplete`.
  return SECRET_AUTOCOMPLETE.test(element.getAttribute('autocomplete') ?? '');
}

/** Le geste écrit-il dans le champ ? Se déplacer (Tab, Échap) ou valider (Entrée) n'écrit pas. */
function writes(request: GuardRequest): boolean {
  if (request.kind === 'type' || request.kind === 'drag') return true;
  if (request.kind !== 'press_key') return false;
  const key = request.key ?? '';
  return Array.from(key).length === 1 || key === 'Space' || key === 'Backspace' || key === 'Delete';
}

/** Le geste peut-il faire suivre un lien ou envoyer un formulaire ? */
function mayNavigate(request: GuardRequest): { activates: boolean; submits: boolean } {
  const enter = request.kind === 'press_key' && request.key === 'Enter';
  const space = request.kind === 'press_key' && (request.key === ' ' || request.key === 'Space');
  return {
    activates: request.kind === 'click' || request.kind === 'toggle' || enter || space,
    submits: enter || (request.kind === 'type' && request.submit === true),
  };
}

export function createLocalGuard(options: LocalGuardOptions = {}): LocalGuard {
  const doc = options.document ?? globalThis.document;
  const maxActions = options.maxActions ?? 40;
  const windowMs = options.windowMs ?? 10_000;
  const now = options.now ?? (() => Date.now());
  const fileIdPattern = options.fileIdPattern ?? DEFAULT_FILE_ID;
  if (!(maxActions >= 1) || !(windowMs > 0)) throw new RangeError('garde : débit positif attendu');
  let recent: number[] = [];

  const policy = (): NavigationPolicy => ({ base: doc.baseURI, allowedOrigins: options.allowedOrigins ?? [] });

  function checkNavigation(address: string): GuardRefusal | undefined {
    const reason = navigationRefusal(address, policy());
    return reason ? { code: 'NAVIGATION_BLOCKED', message: reason } : undefined;
  }

  function rules(request: GuardRequest): GuardRefusal | undefined {
    const elements = [request.element, request.to].filter((el): el is Element => el !== undefined);
    const affected = elements.flatMap(affectedBy);

    if (affected.some(isOffLimits)) {
      return { code: 'FORBIDDEN_ZONE', message: 'Cette zone est interdite à l’agent' };
    }
    if (writes(request) && affected.some(isPasswordField)) {
      return { code: 'SENSITIVE_FIELD', message: 'Un mot de passe est saisi par l’utilisateur, jamais par l’agent' };
    }
    const { activates, submits } = mayNavigate(request);
    if (activates || submits) {
      // Sans activation, on ne suit pas un lien : seul l'envoi du formulaire compte.
      const considered = activates ? affected : affected.filter((el) => !el.matches('a, area'));
      for (const address of destinationsOf(considered, submits)) {
        const refusal = checkNavigation(address);
        if (refusal) return refusal;
      }
    }
    if (request.kind === 'upload' && !(typeof request.fileId === 'string' && fileIdPattern.test(request.fileId))) {
      return { code: 'FILE_NOT_ALLOWED', message: 'Seul un fichier du stockage de la plateforme peut être joint' };
    }
    for (const rule of options.rules ?? []) {
      const refusal = rule.check(request);
      if (refusal) return refusal;
    }
    return undefined;
  }

  /** Fenêtre glissante ; un refus ne compte pas, la fenêtre se libère donc toujours. */
  function overRate(request: GuardRequest): boolean {
    if (request.sameGesture) return false;
    const time = now();
    recent = recent.filter((at) => time - at < windowMs);
    if (recent.length >= maxActions) return true;
    recent.push(time);
    return false;
  }

  return {
    checkNavigation,
    check(request) {
      let refusal = rules(request);
      if (!refusal && overRate(request)) {
        refusal = { code: 'RATE_LIMITED', message: 'Trop de gestes en peu de temps : attendre avant de continuer' };
      }
      if (refusal) options.onRefusal?.({ ...refusal, kind: request.kind });
      return refusal;
    },
  };
}
