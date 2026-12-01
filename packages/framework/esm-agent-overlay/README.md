# @egen-civitas/esm-agent-overlay

**État : squelette (étape F1.6).** Le paquet compile et ne contient encore aucun code fonctionnel ; il est construit en **phase F4**.

Spécification : document d'architecture « L'agent qui agit dans l'interface » et document de suivi « Agent : phases et étapes du développement frontend », dans le dossier `docs/` du dépôt Core.

## Responsabilité

Montrer ce que fait l'agent : **curseur**, **halos** autour des cibles, **bulles** de commentaire. L'overlay est montée **une seule fois**, dans un **Shadow DOM**, au-dessus de tout (y compris des fenêtres modales).

## Ce que ce paquet ne fait pas

- Elle **n'intercepte aucun clic** (`pointer-events: none`).
- Elle **n'écrit aucune couleur en dur** : tout vient des jetons `--egen-agent-*` du thème.
- Elle n'est dessinée **que par l'Interaction Runtime du Core** : une application ne peut pas y afficher un faux curseur ni un faux dialogue (menace T9).
- Elle ne décide d'aucune action et n'exécute aucun geste.

## API publique prévue

| Étape | Élément |
| --- | --- |
| F4.1 | `mountOverlay()` et `unmountOverlay()`, idempotentes |
| F4.2 | Moteur de trajectoire du curseur (fonction pure ; code repris sous licence MIT, mention conservée dans un fichier `NOTICE`) |
| F4.3 | Curseur (SVG) qui persiste entre deux actions d'un run, et animation de clic |
| F4.4 | `highlight(target, { label?, step? })` : halo qui suit le défilement et le redimensionnement |
| F4.5 | Bulle de commentaire placée près de la cible, relayée à une zone `aria-live` polie |
| F4.6 | Impulsion à la place du curseur sur écran tactile |
| F4.7 | Jetons `--egen-agent-*` ; respect de `prefers-reduced-motion` |
| F4.8 | `mapRectFromFrame(rect, frameElement)` : coordonnées d'une iframe vers la page (un seul niveau pour la v1) |
