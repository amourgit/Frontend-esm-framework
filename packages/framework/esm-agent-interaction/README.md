# @egen-civitas/esm-agent-interaction

**État : phase F3 en cours.** F3.1 (perception), F3.2 (cibles), F3.3 (actionneurs), F3.4 (observateur) et F3.5 (garde locale) sont faites ; les étapes suivantes sont décrites plus bas.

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
const snapshot = perception.describe({ maxElements: 300 }); // UiSnapshot (types dans esm-agent-protocol)
perception.resolveRef(snapshot.snapshotId, 'ref_12'); // { ok: true, element } ou STALE_REF
```

| Sujet            | Comportement                                                                                                                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Éléments retenus | contrôles (boutons, liens, champs, listes, cases, onglets, menus), éléments focalisables sans rôle (`generic`) et repères (titres, régions, fenêtres, messages d'état) ; le reste est du décor |
| Nom              | nom **accessible** ARIA (`dom-accessibility-api`) ; pour un message d'état (`status`, `alert`, `log`) et un élément `generic`, à défaut, son texte                                             |
| Masquage         | un champ `type="password"` ou dans une zone `data-agent-sensitive` : `value: null`, `masked: true` ; dans la zone, le texte qui n'est pas une étiquette de champ est `name: null`              |
| Zones interdites | le contenu d'une zone `data-agent-forbidden` n'est pas décrit ; `dialogOpen` reste vrai si une fenêtre y est ouverte                                                                           |
| Cachés           | `hidden`, `display:none`, `aria-hidden`, `inert`, `visibility:hidden`, `<details>` fermé, `<template>` : écartés ; options d'une liste native : à choisir par la liste                         |
| Plafonds         | `maxElements` (300 par défaut, 1 000 au plus) et `maxNodes` (20 000) ; `truncated: true` si coupé                                                                                              |
| Références       | valables pour leur instantané (les 5 derniers) ; élément disparu, ou de rôle ou de nom différent : `STALE_REF` ; le DOM n'est pas retenu en mémoire                                            |
| Mise en page     | `useLayout` (vrai par défaut) exige une boîte à l'écran ; à couper seulement dans un DOM de test, qui n'en a pas                                                                               |

## Cibles (étape F3.2)

```ts
const targets = createTargetResolver({ perception, document, locale: 'fr' });
targets.locate({ role: 'button', name: 'Enregistrer', within: { declaredId: 'register' } });
targets.resolve({ label: 'Nom' }); // locate, puis visible / activé / non recouvert
```

| Sujet                | Comportement                                                                                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ordre des critères   | `declaredId`, `ref` (dernier instantané), `role`+`name`, `label`, `text` ; le premier qui trouve un élément **visible** décide, les suivants servent de repli     |
| Unicité              | un seul élément, sinon `AMBIGUOUS_TARGET` avec les candidats (et `ref` valables dans `snapshotId`) ; jamais « le premier » ; `nth` (à partir de 0) départage      |
| Recherche incomplète | si la page dépasse `maxNodes`, l'unicité n'est pas prouvée : pas de résultat unique                                                                               |
| Comparaison          | insensible à la casse, aux accents et aux blancs multiples ; selon la langue (`locale`, sinon `<html lang>`) ; `name` et `label` en égalité, `text` par inclusion |
| Où chercher          | `within` (une cible, résolue de même), `appId` (`#single-spa-application:<nom>` ou `data-agent-app`), `frameId`, `route` (`*` final admis)                        |
| Cachés               | un élément caché n'est retenu que s'il n'y a **aucun** homonyme visible : `NOT_INTERACTABLE` (`hidden`)                                                           |
| Actionnabilité       | `resolve` : `detached`, `hidden`, `disabled`, `covered` (avec `coveredBy` et `dialog`) ; hors fenêtre : `needsScroll`                                             |
| Protections          | zone `data-agent-forbidden` jamais explorée ; texte d'une zone sensible jamais lu (on ne le devine pas par son nom)                                               |
| Aide à la correction | introuvable : `suggestions` (noms voisins), jamais utilisées d'office ; `ref` périmée : `STALE_REF`                                                               |

## Actionneurs (étape F3.3)

```ts
const actuators = createActuators({ resolver, perception, guard, observer, presenter, files });
await actuators.click({ target: { role: 'button', name: 'Enregistrer' } });
await actuators.type({ target: { label: 'Nom' }, text: 'Obame', submit: true });
```

Chaque geste prend une `Target` **résolue par le résolveur de cibles** (jamais un sélecteur), est jugé par la **garde** (obligatoire) avant le premier événement, puis rend un `ActionResult`. Une interruption (`signal`) lève une `AbortError` : la page reste où le geste s'est arrêté.

| Geste                     | Ce qui est joué                                                                                                                                                                                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `click`, `hover`, `focus` | survol (sorties et entrées), pression, relâchement, clic ; le focus suit la pression ; bouton, double clic, touches de modification                                                                                                                  |
| `type`                    | clic dans le champ, effacement (par défaut), puis par caractère : touche, `beforeinput`, valeur **native** (compatible React), `input`, touche ; `change` quand on quitte le champ ; `submit` = Entrée ; vérifie que le champ contient bien le texte |
| `selectOption`            | liste native (`input`, `change`) ou liste construite (ouvre, clique l'option) ; par valeur ou libellé                                                                                                                                                |
| `toggle`                  | case, radio, interrupteur ; sans effet si l'état est déjà le bon ; vérifie l'état obtenu                                                                                                                                                             |
| `pressKey`                | touche et raccourci sur l'élément qui a le focus ; rejoue les effets qu'un navigateur n'exécute pas pour un événement synthétique : Tab, Entrée et Espace sur un contrôle, envoi du formulaire, caractère, retour arrière                            |
| `scroll`                  | roulette puis déplacement de la zone survolée ou ayant le focus (sinon la page), ou jusqu'à un élément ; dit où l'on en est                                                                                                                          |
| `drag`                    | glisser natif (`dragstart`…`drop`, seulement si la zone accepte) ou au pointeur (déplacements progressifs)                                                                                                                                           |
| `upload`                  | seulement par `fileId` du stockage de la plateforme ; champ désigné par lui-même, son étiquette, `aria-controls` ou son contenu                                                                                                                      |
| `waitFor`                 | une `Observation` (route, élément, texte, champ, fenêtre fermée) jusqu'à l'échéance (5 s par défaut, 120 s au plus) ; lecture seule                                                                                                                  |

Règles : les événements du moteur sont **marqués** (`isEngineEvent`) et jamais « de confiance » ; un geste dont l'effet n'est pas observé n'est pas déclaré réussi ; un champ secret n'est ni écrit, ni lu, ni rendu dans un résultat ; la cible qui n'est pas encore actionnable est attendue (3 s par défaut), sauf ambiguïté ou référence périmée ; le curseur visible (`presenter`) s'affiche **avant** le geste réel, qui part ensuite sur l'élément.

## Observateur (étape F3.4)

```ts
const observer = createObserver({ busyProbes: [() => pendingRequests() > 0] });
const actuators = createActuators({ resolver, perception, guard, observer }); // settle() avant et après chaque geste
const outcome = await observer.guard((signal) => actuators.click({ target }, { signal }));
if (outcome.interrupted) return interruptionResult(outcome.intervention, durationMs); // USER_INTERRUPTED
```

Aucune bibliothèque : ce sont les API standard du navigateur (`MutationObserver`, `isTrusted`, API d'animations, `aria-busy`).

| Sujet                 | Comportement                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Stabilité             | rien n'a changé dans l'arbre (arbres d'ombre compris) depuis `quietMs` (100 ms), pas de `aria-busy="true"` ni de `data-agent-busy` visibles, pas d'animation **finie** en cours (une animation sans fin, comme un indicateur qui tourne, n'attend pas), pas de sonde d'application qui réponde « occupé » ; au plus `stabilizeTimeoutMs` (2 s) : à l'échéance il rend la main **en le disant** (`StabilityReport`) |
| Reprise en main       | un événement **de confiance** de pointeur, clavier, molette ou toucher, **pendant** `guard`, coupe l'action (`AbortSignal`) ; les gestes du moteur n'en déclenchent jamais (non fiables **et** marqués) ; une seule reprise par geste de l'utilisateur ; ni la touche ni la cible ne sont conservées                                                                                                               |
| Défilement            | observé par ses causes (molette, toucher, touches), pas par `scroll`, que le navigateur produit aussi pour ses propres raisons                                                                                                                                                                                                                                                                                     |
| Hors action           | un geste réel ne coupe rien mais se sait : `needsRefresh()` dit qu'il faut relire l'écran avant de continuer                                                                                                                                                                                                                                                                                                       |
| Verrouillage (option) | `inputLock` : un voile transparent capte les pointeurs pendant l'action ; le clavier reprend la main ; invisible pour la perception et le recouvrement ; les commandes de l'utilisateur sur l'agent se posent au-dessus                                                                                                                                                                                            |

Contrat pour les auteurs d'apps et du panneau :

| Attribut              | Effet                                                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `data-agent-overlay`  | ce que le moteur dessine (curseur, halos, commentaires, voile) : ni lu, ni cherché, ni recouvrant, ses changements ne comptent pas |
| `data-agent-controls` | les commandes de l'utilisateur sur l'agent (Arrêter, Approuver) : un geste dessus n'est pas une reprise en main                    |
| `data-agent-volatile` | une zone qui change toujours (horloge, flux) : ses changements et ses animations n'empêchent pas la stabilité                      |
| `data-agent-busy`     | l'écran charge (déjà documenté) ; `data-agent-busy="false"` pour le retirer                                                        |

## Garde locale (étape F3.5)

```ts
const guard = createLocalGuard({ allowedOrigins: ['https://*.exemple.test'], maxActions: 40, windowMs: 10_000 });
createActuators({ resolver, perception, guard, observer });
guard.checkNavigation(url); // même règle pour une navigation demandée par adresse
```

| Refus                                                                                                                                                      | Code                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| écrire dans un mot de passe (`type="password"`, ou `autocomplete` mot de passe ou code à usage unique)                                                     | `SENSITIVE_FIELD`    |
| agir dans `data-agent-forbidden`, `data-agent-controls` (l'agent ne s'approuve pas lui-même) ou `data-agent-overlay`, arbres d'ombre et étiquettes compris | `FORBIDDEN_ZONE`     |
| suivre un lien ou envoyer un formulaire vers `javascript:`, `data:`, `mailto:` ou une origine non autorisée                                                | `NAVIGATION_BLOCKED` |
| joindre autre chose qu'un identifiant de fichier (chemin, adresse)                                                                                         | `FILE_NOT_ALLOWED`   |
| plus de 40 gestes en 10 s (fenêtre glissante, un refus ne compte pas)                                                                                      | `RATE_LIMITED`       |

La garde tient seule (elle ne suppose pas que l'élément vienne du résolveur). Des `rules` d'application ajoutent des refus sans pouvoir en retirer. `onRefusal` sert au journal, sans texte ni cible. Aucun outil n'exécute de code. **Limite** : une page qui navigue par son propre code (`onclick`, routeur, `window.open`) ne se devine pas depuis le geste.

## API publique prévue

| Étape | Élément                                                                                                                                                    |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F3.6  | Rapporteur : chaque action renvoie un `ActionResult` avec observation et vérification                                                                      |
| F3.7  | `declareAgentAction` et `useAgentAction` ; attributs `data-agent-id`, `data-agent-risk`, `data-agent-sensitive`, `data-agent-forbidden`, `data-agent-busy` |
| F3.8  | Publication des descripteurs des outils `ui.*` et de `navigate` dans le registre du canal                                                                  |
