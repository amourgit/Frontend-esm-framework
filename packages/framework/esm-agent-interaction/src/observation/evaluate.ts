/**
 * Évaluation d'une `Observation` (route, élément visible, texte présent, valeur d'un champ, fenêtre
 * fermée) sur la page. Sert à `ui.wait_for` (F3.3) et servira à la vérification des actions (F3.6).
 * Une valeur sensible n'est jamais comparée ni rendue.
 */
import type { Observation } from '@egen-civitas/esm-agent-protocol';
import { isSecretField, readValue } from '../fields.js';
import type { Perception } from '../perception/perception.js';
import { routeMatches } from '../targets/route.js';
import type { TargetResolver } from '../targets/resolver.js';

export interface ObservationDeps {
  resolver: TargetResolver;
  perception: Perception;
  document: Document;
}

export type ObservationOutcome =
  | { ok: boolean; observed: unknown }
  /** Cette observation ne se fait pas sur l'écran (lecture par connecteur). */
  | { unsupported: string };

export function evaluateObservation(observation: Observation, deps: ObservationDeps): ObservationOutcome {
  const { resolver, perception, document: doc } = deps;
  switch (observation.observe) {
    case 'route': {
      const current = `${doc.location.pathname}${doc.location.search}`;
      return { ok: routeMatches(doc.location, observation.equals), observed: { route: current } };
    }
    case 'elementVisible': {
      const found = resolver.locate(observation.target);
      return found.ok
        ? { ok: true, observed: { visible: true } }
        : { ok: false, observed: { visible: false, code: found.code } };
    }
    case 'textContains': {
      const found = resolver.containsText(observation.text, observation.within);
      return found.ok
        ? { ok: found.present, observed: { present: found.present } }
        : { ok: false, observed: { code: found.code } };
    }
    case 'fieldValue': {
      const found = resolver.locate(observation.target);
      if (!found.ok) return { ok: false, observed: { code: found.code } };
      if (isSecretField(found.element)) return { ok: false, observed: { masked: true } };
      const value = readValue(found.element);
      return { ok: value === observation.equals, observed: { value } };
    }
    case 'dialogClosed': {
      const open = perception.isDialogOpen();
      return { ok: !open, observed: { dialogOpen: open } };
    }
    case 'recordField':
      return { unsupported: 'Observation par connecteur : hors du plan interface' };
    default:
      return { unsupported: 'Observation inconnue' };
  }
}
