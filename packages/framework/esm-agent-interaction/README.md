# @egen-civitas/esm-agent-interaction

**État : phase F3 en cours.** F3.1 (perception) et F3.2 (cibles) sont faites ; les étapes suivantes sont décrites plus bas.

Spécification : document d'architecture « L'agent qui agit dans l'interface » et document de suivi « Agent : phases et étapes du développement frontend », dans le dossier `docs/` du dépôt Core.

## Responsabilité

L'**Interaction Runtime** tourne dans la page : il **lit** l'écran, **exécute** clics et saisies, **détecte** l'intervention de l'utilisateur et applique une **garde locale**. Il est chargé par le Core et par les applications montées en iframe.

## Ce que ce paquet ne fait pas

- Il **n'a aucune autorité** : il n'exécute que des ordres signés par le backend.
- Il **ne contacte aucun connecteur** (le plan Provider relève d'un autre composant).
- Il n'existe **aucun outil d'exécution de code arbitraire**.
- Il ne dessine pas lui-même le curseur, les halos et les bulles : c'est `esm-agent-overlay`.
- Il n'ouvre aucune connexion : il enregistre ses outils dans le registre de `esm-agent-channel`.

## Perception (étape F3.1)

```ts
const perception = createPerception({ document, frameId: 'main' });
const snapshot = perception.describe({ maxElements: 300 });   // UiSnapshot (types dans esm-agent-protocol)
perception.resolveRef(snapshot.snapshotId, 'ref_12');         // { ok: true, element } ou STALE_REF
```

| Sujet | Comportement |
| --- | --- |
| Éléments retenus | contrôles (boutons, liens, champs, listes, cases, onglets, menus), éléments focalisables sans rôle (`generic`) et repères (titres, régions, fenêtres, messages d'état) ; le reste est du décor |
| Nom | nom **accessible** ARIA (`dom-accessibility-api`) ; pour un message d'état (`status`, `alert`, `log`) et un élément `generic`, à défaut, son texte |
| Masquage | un champ `type="password"` ou dans une zone `data-agent-sensitive` : `value: null`, `masked: true` ; dans la zone, le texte qui n'est pas une étiquette de champ est `name: null` |
| Zones interdites | le contenu d'une zone `data-agent-forbidden` n'est pas décrit ; `dialogOpen` reste vrai si une fenêtre y est ouverte |
| Cachés | `hidden`, `display:none`, `aria-hidden`, `inert`, `visibility:hidden`, `<details>` fermé, `<template>` : écartés ; options d'une liste native : à choisir par la liste |
| Plafonds | `maxElements` (300 par défaut, 1 000 au plus) et `maxNodes` (20 000) ; `truncated: true` si coupé |
| Références | valables pour leur instantané (les 5 derniers) ; élément disparu, ou de rôle ou de nom différent : `STALE_REF` ; le DOM n'est pas retenu en mémoire |
| Mise en page | `useLayout` (vrai par défaut) exige une boîte à l'écran ; à couper seulement dans un DOM de test, qui n'en a pas |

## Cibles (étape F3.2)

```ts
const targets = createTargetResolver({ perception, document, locale: 'fr' });
targets.locate({ role: 'button', name: 'Enregistrer', within: { declaredId: 'register' } });
targets.resolve({ label: 'Nom' });   // locate, puis visible / activé / non recouvert
```

| Sujet | Comportement |
| --- | --- |
| Ordre des critères | `declaredId`, `ref` (dernier instantané), `role`+`name`, `label`, `text` ; le premier qui trouve un élément **visible** décide, les suivants servent de repli |
| Unicité | un seul élément, sinon `AMBIGUOUS_TARGET` avec les candidats (et `ref` valables dans `snapshotId`) ; jamais « le premier » ; `nth` (à partir de 0) départage |
| Recherche incomplète | si la page dépasse `maxNodes`, l'unicité n'est pas prouvée : pas de résultat unique |
| Comparaison | insensible à la casse, aux accents et aux blancs multiples ; selon la langue (`locale`, sinon `<html lang>`) ; `name` et `label` en égalité, `text` par inclusion |
| Où chercher | `within` (une cible, résolue de même), `appId` (`#single-spa-application:<nom>` ou `data-agent-app`), `frameId`, `route` (`*` final admis) |
| Cachés | un élément caché n'est retenu que s'il n'y a **aucun** homonyme visible : `NOT_INTERACTABLE` (`hidden`) |
| Actionnabilité | `resolve` : `detached`, `hidden`, `disabled`, `covered` (avec `coveredBy` et `dialog`) ; hors fenêtre : `needsScroll` |
| Protections | zone `data-agent-forbidden` jamais explorée ; texte d'une zone sensible jamais lu (on ne le devine pas par son nom) |
| Aide à la correction | introuvable : `suggestions` (noms voisins), jamais utilisées d'office ; `ref` périmée : `STALE_REF` |

## API publique prévue

| Étape | Élément |
| --- | --- |
| F3.3 | Actionneurs `ui.click`, `ui.hover`, `ui.type`, `ui.select_option`, `ui.toggle`, `ui.press_key`, `ui.scroll`, `ui.drag`, `ui.upload`, `ui.focus`, `ui.wait_for` : séquences d'événements réels |
| F3.4 | Observateur : stabilité de l'écran, intervention de l'utilisateur (`USER_INTERRUPTED`), marquage des événements produits par le moteur |
| F3.5 | Garde locale : `SENSITIVE_FIELD`, `FORBIDDEN_ZONE`, `NAVIGATION_BLOCKED`, `FILE_NOT_ALLOWED`, `RATE_LIMITED` |
| F3.6 | Rapporteur : chaque action renvoie un `ActionResult` avec observation et vérification |
| F3.7 | `declareAgentAction` et `useAgentAction` ; attributs `data-agent-id`, `data-agent-risk`, `data-agent-sensitive`, `data-agent-forbidden`, `data-agent-busy` |
| F3.8 | Publication des descripteurs des outils `ui.*` et de `navigate` dans le registre du canal |
