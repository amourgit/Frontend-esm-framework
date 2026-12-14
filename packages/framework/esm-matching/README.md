# @egen-civitas/esm-matching

Moteur générique : **une donnée** est vérifiée contre **des configurations**, avec progression en temps réel, résultat
détaillé et actions contrôlées. **Guide d’utilisation : `docs/matching/GUIDE.md`.** Architecture :
`docs/matching/ARCHITECTURE.md`.
Tout est aussi exporté par `@egen-civitas/esm-framework`.

## Exemple de bout en bout : router une demande

```tsx
import { createMatchingEngine, matchAll, matchAny, matchRule, useMatching } from '@egen-civitas/esm-framework';

// 1. Créer le moteur une seule fois, hors du composant.
const engine = createMatchingEngine({
  categories: { routage: { strategy: 'first-match' } },
  ports: { toast: ({ title }) => monToast(title) }, // fourni par l'application
  matchers: [
    {
      id: 'dossier-urgent',
      category: 'routage',
      priority: 10,
      match: matchAll([
        matchRule('reference', 'regex', '^URG-\\d{4}$', { type: 'string', normalize: ['trim'] }),
        matchAny([
          matchRule('montant', 'gte', 1000, { type: 'number', coerce: true }),
          matchRule('tags', 'contains', 'prioritaire', { type: 'array', onMissing: 'mismatch' }),
        ]),
      ]),
      actions: {
        onMatch: [
          { type: 'store', params: { name: 'demandes', key: 'derniere' } },
          { type: 'toast', params: { title: 'Demande urgente', kind: 'warning' } },
          { type: 'navigate', params: { to: '${egenSpaBase}/urgences' } },
        ],
        onMismatch: [{ type: 'toast', params: { title: 'Circuit normal' } }],
      },
    },
  ],
});

// 2. L'utiliser dans un composant.
function Formulaire({ valeurs }) {
  const { match, cancel, snapshot, result, isRunning } = useMatching(engine);

  return (
    <>
      <button disabled={isRunning} onClick={() => match(valeurs)}>
        Vérifier
      </button>
      {isRunning && <button onClick={cancel}>Annuler</button>}
      {snapshot && <progress value={snapshot.progress.ratio} />}
      {snapshot &&
        Object.values(snapshot.nodes).map((node) => (
          <p key={node.key}>
            {node.label ?? node.id} : {node.status} {node.reason}
          </p>
        ))}
      {result && <strong>{result.outcome}</strong>}
    </>
  );
}
```

Ce qui se passe avec `{ reference: ' URG-2026 ', montant: '2500' }` :

1. `reference` est nettoyée (`trim`) puis respecte le motif : `matched`.
2. `montant` est converti en 2500, au moins égal à 1000 : `matched`. Le OU est donc réussi ; `tags` n'est pas lu (`skipped`).
3. Le ET est réussi : le matcher `dossier-urgent` est `matched`.
4. Après toute l'évaluation : écriture dans le store `egen-matching:demandes`, toast, redirection.

Une valeur `null` compte comme un champ absent : un opérateur `acceptsMissing` reçoit alors `undefined`.

## Référence rapide

| Élément                              | Valeurs                                                                                                                                                                                                                             |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types                                | `unknown`, `string`, `number`, `integer`, `boolean`, `date`, `array`, `object`, `email`, `url`, `uuid`, et les vôtres (`dataTypes`)                                                                                                 |
| Opérateurs                           | `exists`, `empty`, `equals`, `oneOf`, `contains`, `containsAll`, `containsAny`, `startsWith`, `endsWith`, `regex`, `length`, `gt`, `gte`, `lt`, `lte`, `between`, `hasKeys`, et les vôtres (`operators`, synchrones ou asynchrones) |
| Actions                              | `store`, `navigate`, `toast`, `notify`, `emit`, et les vôtres (`actions`)                                                                                                                                                           |
| Niveaux d'actions                    | règle, groupe, matcher, catégorie, run (`runActions`) ; `onMatch`, `onMismatch`, `onError`                                                                                                                                          |
| Suivi temps réel                     | `run.subscribe` (état), `run.onEvent` (événements), `useMatching`, `useMatchSnapshot`                                                                                                                                               |
| Configurations ajoutées à chaud      | `const retirer = engine.register(matcher)`                                                                                                                                                                                          |
| Comparer deux champs                 | `matchRule('confirmation', 'equals', { $ref: 'motDePasse' })`                                                                                                                                                                       |
| Valeur venant de l'application       | `{ $context: 'utilisateur.id' }` avec `engine.run(donnee, { context })`                                                                                                                                                             |
| Simulation sans effet                | `engine.run(donnee, { dryRun: true })`                                                                                                                                                                                              |
| Réponse immédiate (filtrer un rendu) | `engine.test(donnee).outcome === 'matched'`                                                                                                                                                                                         |

Le moteur s'exécute dans le navigateur : il ne remplace jamais un contrôle côté serveur.
