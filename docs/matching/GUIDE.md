# Guide d'utilisation du système de matching

Paquet : `@egen-civitas/esm-matching`, aussi exporté par `@egen-civitas/esm-framework` (importer depuis ce dernier dans
une application). Pour le fonctionnement interne : [`ARCHITECTURE.md`](./ARCHITECTURE.md).

## 1. L'idée en une minute

Vous décrivez des **règles**. Vous présentez une **donnée**. Le moteur répond si elle correspond, et peut agir.

```
règles (votre configuration) ─┐
                              ├─► moteur ─► résultat ─► actions (facultatif)
donnée à vérifier ────────────┘
```

Trois mots suffisent pour commencer :

- **Règle** : un test sur un champ. « Le champ `age` est supérieur ou égal à 18. »
- **Groupe** : plusieurs règles liées par ET, OU, etc.
- **Matcher** : une configuration nommée (un identifiant + un arbre de règles + des actions).

## 2. Premier exemple

```ts
import { createMatchingEngine, matchAll, matchRule } from '@egen-civitas/esm-framework';

// Une seule fois, en dehors des composants.
const engine = createMatchingEngine({
  matchers: [
    {
      id: 'majeur-inscrit',
      match: matchAll([
        matchRule('age', 'gte', 18, { type: 'number' }),
        matchRule('statut', 'equals', 'inscrit'),
      ]),
    },
  ],
});

engine.test({ age: 20, statut: 'inscrit' }).outcome; // 'matched'
engine.test({ age: 15, statut: 'inscrit' }).outcome; // 'mismatched'
engine.test({ statut: 'inscrit' }).outcome; // 'error' : l'âge est absent
```

## 3. Lire un résultat

| `outcome` | Signification |
| --- | --- |
| `matched` | La donnée correspond. |
| `mismatched` | La donnée ne correspond pas. |
| `error` | Impossible de le dire (champ absent, mauvais type, opérateur en panne, délai dépassé). |
| `skipped` | Rien n'a été évalué (condition `when` non remplie, aucun matcher). |

**Règle d'or** : n'autorisez quelque chose que si `outcome === 'matched'`. N'écrivez jamais
`outcome !== 'mismatched'`, qui laisserait passer les erreurs.

## 4. Choisir : `test` ou `run`

| Besoin | Méthode |
| --- | --- |
| Filtrer une liste, afficher ou masquer pendant un rendu | `engine.test(donnee)` : réponse immédiate |
| Suivre la progression, interroger un serveur, déclencher des actions | `engine.run(donnee)` ou `engine.match(donnee)` |

`test` n'exécute **aucune action** et refuse les opérateurs asynchrones.

## 5. Écrire des règles

`matchRule(champ, opérateur, paramètres, options)`

- **Champ** : `'nom'`, `'adresse.ville'`, `'tags.0'`, `['a', 'b']`, ou `undefined` pour la donnée entière.

### Opérateurs fournis

| Opérateur | Paramètres | Vrai quand |
| --- | --- | --- |
| `exists` | aucun | le champ est présent |
| `empty` | aucun | absent, `''`, `[]` ou `{}` |
| `equals` | une valeur | égalité (objets et listes comparés en profondeur) |
| `oneOf` | une liste | la valeur est dans la liste |
| `contains` | une valeur | le texte ou la liste la contient |
| `containsAll` / `containsAny` | une liste | contient toutes / au moins une |
| `startsWith` / `endsWith` | un texte | commence / finit par |
| `regex` | `'motif'`, `/motif/i` ou `{ pattern, flags }` | le texte respecte le motif |
| `length` | `{ min?, max?, equals? }` | longueur d'un texte ou d'une liste |
| `gt`, `gte`, `lt`, `lte` | nombre, ou date ISO | comparaison |
| `between` | `{ min, max, exclusive? }` | dans l'intervalle |
| `hasKeys` | liste de clés | l'objet possède ces clés |

### Types de données (`type`)

`unknown` (défaut), `string`, `number`, `integer`, `boolean`, `date`, `array`, `object`, `email`, `url`, `uuid`.
Avec `coerce: true`, `'12'` devient `12` pour un `number`.

### Options d'une règle

| Option | Effet |
| --- | --- |
| `normalize` | `['trim', 'lowercase', 'collapse-spaces', 'strip-accents']` |
| `onMissing` | champ absent ou `null` : `'error'` (défaut), `'mismatch'`, `'match'`, `'skip'` |
| `onInvalid` | mauvais type : `'error'` (défaut), `'mismatch'` |
| `each` | le champ est une liste : `'some'`, `'every'` (liste vide : échec), `'none'` |
| `negate` | inverse le résultat ; ne transforme jamais une erreur en succès |
| `when` | la règle n'est évaluée que si cette condition réussit |
| `priority` | plus grand = évalué plus tôt |
| `timeoutMs` | délai maximal (mode `run`) |
| `enabled` | `false` pour désactiver |
| `id`, `label`, `meta` | repères repris dans la progression |

```ts
matchRule('ville', 'equals', 'Libreville', { normalize: ['trim', 'lowercase'], onMissing: 'mismatch' });
```

### Comparer à un autre champ ou à une valeur de l'application

```ts
matchRule('confirmation', 'equals', { $ref: 'motDePasse' }); // un autre champ de la donnée
matchRule('auteur', 'equals', { $context: 'utilisateur.id' }); // fourni au moment de la vérification
engine.test(donnee, { context: { utilisateur: { id: 'u1' } } });
```

## 6. Combiner : ET, OU et les autres

| Fonction | Réussit quand |
| --- | --- |
| `matchAll([...])` | toutes les règles réussissent (ET) |
| `matchAny([...])` | au moins une réussit (OU) |
| `matchNone([...])` | aucune ne réussit |
| `matchAtLeast(n, [...])` | au moins `n` réussissent |
| `matchExactly(n, [...])` | exactement `n` réussissent |

Les groupes s'imbriquent : « (A et B) ou C » s'écrit `matchAny([matchAll([A, B]), C])`.

Options d'un groupe : `execution: 'parallel'` (vérifications simultanées), `shortCircuit: false` (tout évaluer même si
le résultat est déjà certain), `negate`, `when`, `priority`, `actions`.

## 7. Plusieurs configurations et catégories

```ts
const routage = createMatchingEngine({
  categories: { orientation: { strategy: 'first-match' } },
  matchers: [
    { id: 'urgent', category: 'orientation', priority: 10, match: matchRule('niveau', 'equals', 'urgent') },
    { id: 'normal', category: 'orientation', match: matchRule('niveau', 'exists') },
  ],
});

routage.test({ niveau: 'urgent' }).matchers; // { urgent: 'matched', normal: 'skipped' }
```

- `strategy: 'all'` (défaut) : tous les matchers sont évalués. `'first-match'` : on s'arrête au premier qui réussit.
- `first-match` s'arrête aussi sur une erreur, sauf avec `onError: 'continue'`.
- `test` et `run` acceptent `{ categories: [...], matchers: [...] }` pour n'en évaluer qu'une partie.
- Ajout à chaud : `const retirer = engine.register(matcher);` puis `retirer()`. `engine.list()` les énumère.

## 8. Agir sur le résultat

Les actions se placent sur une règle, un groupe, un matcher, une catégorie ou le run entier (`runActions`), sous
`onMatch`, `onMismatch` ou `onError`.

| Action | Paramètres | Effet |
| --- | --- | --- |
| `store` | `{ name, key, value?, mode? }` | écrit dans le store `egen-matching:<name>` (`'set'` ou `'append'`) |
| `navigate` | `{ to }` | redirige (chemin interne, ou origine autorisée) |
| `toast` / `notify` | `{ title, message?, kind? }` | appelle la fonction fournie par votre application |
| `emit` | `{ event, detail? }` | émet l'événement navigateur `egen-matching:<event>` |

`toast` et `notify` exigent un **port** (la fonction qui affiche réellement) :

```ts
const engine = createMatchingEngine({
  ports: { toast: ({ title, kind }) => afficherToast(title, kind) },
  matchers: [
    {
      id: 'dossier-complet',
      match: matchRule('pieces', 'length', { min: 3 }),
      actions: {
        onMatch: [{ type: 'toast', params: { title: 'Dossier complet', kind: 'success' } }],
        onMismatch: [{ type: 'navigate', params: { to: '${egenSpaBase}/pieces-manquantes' } }],
      },
    },
  ],
});

await engine.match({ pieces: ['a', 'b', 'c'] });
```

`'${egenSpaBase}/…'` s'écrit avec des **apostrophes simples** : c'est un texte remplacé par le framework.

Une action de votre application :

```ts
const engine = createMatchingEngine({
  actions: [{ name: 'journaliser', run: (params, contexte) => journal(params.message, contexte.outcome) }],
  matchers: [
    { id: 'm', match: matchRule('a', 'exists'), actions: { onMatch: [{ type: 'journaliser', params: { message: 'ok' } }] } },
  ],
});
```

Quand s'exécutent-elles ? Par défaut **après** toute l'évaluation. `actionTiming: 'immediate'` les lance dès qu'un nœud
est résolu. `engine.run(donnee, { dryRun: true })` les liste sans les exécuter. `onFailure: 'stop'` sur une action
annule les suivantes si elle échoue.

## 9. Suivre la progression en temps réel

```ts
const run = engine.run(donnee);
const arreter = run.subscribe((etat) => console.log(etat.progress.ratio, etat.status)); // de 0 à 1
run.onEvent((evenement) => console.log(evenement.type));
const resultat = await run.result; // ou run.cancel()
arreter();
```

`resultat` contient `status` (`completed`, `cancelled`, `timed-out`, `failed`), `outcome`, `matchers`, `categories`,
`nodes` (clé `matcher/nœud`, avec `status` et `reason`) et `actions`. L'état et les événements ne contiennent jamais la
donnée vérifiée.

## 10. Dans un composant React

```tsx
import { useMatching } from '@egen-civitas/esm-framework';

function Verification({ valeurs }) {
  const { match, cancel, snapshot, result, isRunning } = useMatching(engine);
  return (
    <>
      <button disabled={isRunning} onClick={() => match(valeurs)}>Vérifier</button>
      {isRunning && <button onClick={cancel}>Annuler</button>}
      {snapshot && <progress value={snapshot.progress.ratio} />}
      {result && <p>{result.outcome === 'matched' ? 'Conforme' : 'Non conforme ou indéterminé'}</p>}
    </>
  );
}
```

Un nouveau `match` annule le précédent ; le démontage du composant annule le run. `useMatchSnapshot(run, selecteur)`
limite les rendus à une partie de l'état.

## 11. Étendre : opérateurs et types

```ts
const engine = createMatchingEngine({
  dataTypes: [
    {
      name: 'matricule',
      parse: (v) => (typeof v === 'string' && /^M-\d+$/.test(v) ? { ok: true, value: v } : { ok: false }),
    },
  ],
  operators: [
    { name: 'connuDuServeur', evaluate: async (valeur, _params, { signal }) => verifierAuServeur(valeur, signal) },
  ],
  matchers: [{ id: 'agent', match: matchRule('matricule', 'connuDuServeur', undefined, { type: 'matricule' }) }],
});
```

Un opérateur retourne un booléen. S'il est asynchrone, utiliser `run` / `match`. Options : `prepare` (valider les
paramètres à l'enregistrement), `acceptsMissing`, `staticParams` (interdit `$ref` / `$context`), `normalizeParams`.

## 12. Sécurité

- La configuration est faite de **données pures** (elle peut venir d'un serveur) ; le code est enregistré par nom.
- `policy: { allowedActions, allowedOrigins, authorize }` limite les actions.
- Une clé mal écrite ou un motif dangereux lève `MatchingConfigError` à l'enregistrement.
- Limites par défaut : profondeur 12, 500 nœuds, 200 matchers, 5 s par règle, 30 s par run (`limits` pour les changer).
- **Le moteur tourne dans le navigateur : le serveur doit refaire tout contrôle d'accès.**

## 13. Bonnes pratiques et dépannage

| Situation | Explication et solution |
| --- | --- |
| `error` au lieu de `mismatched` | Champ absent, `null` ou de mauvais type. Ajouter `onMissing: 'mismatch'`. |
| « l'action … exige le port » | Fournir `ports.toast` ou `ports.notify`. |
| « l'opérateur … est asynchrone » | Utiliser `run` / `match` au lieu de `test`. |
| « clé(s) inconnue(s) » | Faute de frappe dans la configuration ; le message donne l'emplacement. |
| Liste lente à filtrer | Créer le moteur **une fois**, hors de la boucle et hors du rendu. |
| Pourquoi ce résultat ? | Avec `run`, lire `resultat.nodes[...].reason`. |

## 14. Exemple complet : valider puis orienter une demande

```ts
const demandes = createMatchingEngine({
  ports: { toast: ({ title }) => afficherToast(title) },
  matchers: [
    {
      id: 'demande-prioritaire',
      match: matchAll([
        matchRule('reference', 'regex', '^DEM-\\d{4}$', { type: 'string', normalize: ['trim'] }),
        matchAny([
          matchRule('montant', 'gte', 1000, { type: 'number', coerce: true }),
          matchRule('tags', 'contains', 'urgent', { type: 'array', onMissing: 'mismatch' }),
        ]),
      ]),
      actions: {
        onMatch: [
          { type: 'store', params: { name: 'demandes', key: 'derniere' } },
          { type: 'toast', params: { title: 'Demande prioritaire' } },
          { type: 'navigate', params: { to: '${egenSpaBase}/prioritaires' } },
        ],
        onMismatch: [{ type: 'toast', params: { title: 'Circuit normal' } }],
        onError: [{ type: 'toast', params: { title: 'Demande incomplète' } }],
      },
    },
  ],
});

const resultat = await demandes.match({ reference: ' DEM-2026 ', montant: '2500' });
```

Dans l'ordre : la référence est nettoyée puis vérifiée ; le montant est converti et dépasse 1000, donc le OU réussit ;
le matcher est `matched` ; puis le store est écrit, le toast affiché et la redirection faite.
