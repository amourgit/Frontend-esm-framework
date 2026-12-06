# @egen-civitas/sdk

Point d'entrée unique pour développer une application intégrée au Shell EGEN.

```ts
import { connect } from '@egen-civitas/sdk';

const egen = await connect({
  moduleName: '@acme/dossier-app',
  hostOrigins: ['https://egen.exemple.org'],
  capabilities: ['navigation', 'notifications', 'tenant'],
  required: ['navigation'],          // échoue (EgenError DENIED) si non accordée
});

egen.mode;          // 'embedded' | 'standalone'
await egen.navigation.report('/dossiers/42');
await egen.notify({ kind: 'success', title: 'Enregistré' }, localToast);
console.table(egen.diagnose());      // pistes lisibles en cas de refus / d'absence de Shell
```

## Modes

| Mode | Quand | Comportement |
|---|---|---|
| `embedded` | page dans une iframe du Shell | protocole v2 (MessageChannel, nonce, grants) via `@egen-civitas/esm-embed-client` |
| `standalone` | hors Shell, ou Shell muet en `auto` | runtime local : navigation → History, événements locaux, `notify` → affichage local, le reste est refusé `UNSUPPORTED_IN_MODE` |

`mode: 'auto'` (défaut) choisit seul ; `'embedded'` exige le Shell (`TIMEOUT` sinon) ; `'standalone'` ne tente jamais de connexion.

## Tester

`@egen-civitas/sdk/testing` : `createTestShell({ manifest })` simule le Shell sans navigateur (modes `embedded` et `standalone`). Il sert les
intents du manifeste (`provides`, avec `query`) sous `/<route>` et signale dans `shell.warnings` les paramètres d'intent qu'un vrai Shell écarterait.

## Compatibilité

`connectToEgen` et `EgenClient` restent exportés (aucune app existante à migrer). Les erreurs sont les `EmbedError` du protocole
(`EgenError` en est l'alias ; `isEgenError(e, code?)`). La référence des capacités est générée :
`@egen-civitas/esm-embed-protocol/docs/CAPABILITIES.generated.md`.
