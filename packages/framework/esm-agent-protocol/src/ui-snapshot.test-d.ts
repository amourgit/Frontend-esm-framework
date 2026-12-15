import { expectTypeOf } from 'vitest';
import type { UiElement, UiSnapshot } from './index.js';

// L'exemple du §13.3 du document d'architecture doit être un instantané valide.
const snapshot = {
  snapshotId: 'snap_7f3a',
  route: '/personnes/nouveau',
  title: 'Nouveau vacataire',
  dialogOpen: false,
  focus: 'ref_12',
  truncated: false,
  elements: [
    {
      ref: 'ref_12',
      role: 'textbox',
      name: 'Nom',
      value: '',
      state: { required: true, invalid: false, disabled: false },
      visible: true,
      bounds: { x: 320, y: 188, w: 280, h: 40 },
      declaredId: 'person:lastname',
      riskHint: null,
      frameId: 'main',
    },
    {
      ref: 'ref_31',
      role: 'button',
      name: 'Enregistrer',
      state: { disabled: false },
      visible: true,
      bounds: { x: 840, y: 620, w: 140, h: 40 },
      declaredId: null,
      riskHint: 'reversible',
      frameId: 'main',
    },
  ],
} satisfies UiSnapshot;

expectTypeOf(snapshot.elements[0]).toMatchTypeOf<UiElement>();
// @ts-expect-error une valeur masquée est `null`, jamais autre chose qu'un texte ou `null`
const bad: UiElement['value'] = 12;
void bad;
