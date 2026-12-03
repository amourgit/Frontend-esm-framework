# @egen-civitas/esm-agent-testing

**État : étape F1.7 faite** (simulateur de canal, faux navigateur, faux connecteurs). Le paquet est privé jusqu'à l'étape F1.8.

Spécification : document d'architecture « L'agent qui agit dans l'interface » (section des simulateurs) et document de suivi « Agent : phases et étapes du développement frontend » (étape F1.7), dans le dossier `docs/` du dépôt Core.

## Responsabilité

Permettre de tester **tout le frontend sans backend** : un faux backend qui envoie des ordres, un faux navigateur, de faux connecteurs. Modèle : `esm-embed-testing`.

## Ce que ce paquet ne fait pas

- Ce n'est **pas un backend** : il ne contient aucune logique d'agent ni de passerelle de capacités ; il rejoue des scénarios.
- Il n'est pas destiné à être chargé en production.
- Il ne vérifie pas les signatures à la place du canal : il les **émet** (la vérification est celle de `esm-agent-channel`, étape F2.4, qui s'appuie sur le contrat de `esm-agent-protocol`). `verifyTestJws` n'existe que pour contrôler les tests.
- Il ne refuse pas encore un ticket de connexion déjà utilisé : cela relève de l'étape F2.3.

## Simulateur de canal

```ts
import { createChannelSimulator } from '@egen-civitas/esm-agent-testing';

const sim = createChannelSimulator();
const url = await sim.start();            // ws://127.0.0.1:<port libre>
// ... le navigateur sous test se connecte à `url` ...
await sim.waitForConnection();
await sim.sendToolCall({ tool: 'ui.click', arguments: { target: { role: 'button' } }, runId: 'run_01', actionId: 'a14' });
const result = await sim.waitFor('tool.result');
await sim.stop();
```

| Besoin | API |
| --- | --- |
| Ordre **signé** (JWS ES256, en-tête `typ` dédié ; claims `aud`, `sub`, `iat`, `exp`, `jti` = `callId`, **`tool`, `arguments`, `timeoutMs`**, `runId`, `actionId`) | `sendToolCall`, `toolCall` (sans envoyer), `sim.signer.jwks` (clé publique) |
| Ordre invalide à dessein | `signed: false`, `claims: { aud, exp, arguments… }` (contenu signé différent du contenu en clair), `signer` (autre clé) |
| Accueil | réponse automatique à `session.hello` par `session.welcome` (capacités demandées que le serveur sert ; options `capabilities`, `heartbeatMs`, `autoWelcome`) ; `sessionId` = `subject` = `sub` des ordres |
| Autres messages du backend | `sendToolCancel`, `sendRunEvent`, `send`, `sendRaw`, `envelope` |
| **Coupure** de connexion | `dropConnection` (brutale, code 1006 côté navigateur), `closeConnection(code, motif)` |
| **Latence** | option `latencyMs`, `setLatency(ms)` |
| **Doublons** | `sendDuplicate(message, fois)` (même `id`) |
| **Message trop gros** | `sendOversized(octets)` ; option `maxClientMessageBytes` (le navigateur reçoit le code 1009) |
| Ce que le navigateur a envoyé | `received`, `invalid` (avec la phrase d'erreur), `closes` |
| Attendre | `waitFor(type ou prédicat, { timeoutMs, since })`, `waitForConnection`, `waitForDisconnect` |
| **Scénario** (le « planificateur scripté ») | `play([{ toolCall }, { expect: 'tool.result' }, { runEvent }, { delayMs }, { drop: true }…])` |

Le simulateur répond seul à `ping` par `pong` (option `autoPong`). Les tests montrent la **chaîne de vérification** que fera le canal (message valide, signature, claims, destinataire, session, heure, identité entre le contenu en clair et le contenu signé) et que **chaque altération d'un ordre est refusée**. Il n'écoute que sur `127.0.0.1`. Les clés de signature sont **éphémères** : à ne jamais réutiliser hors des tests.

## Faux navigateur

`createFakeBrowser({ url?, html?, width?, height? })` renvoie un `window` et un `document` réels (basés sur `happy-dom`), avec `navigate(chemin)` et `close()`. De quoi tester le moteur d'interaction sans lancer de navigateur.

## Faux connecteurs (plan Provider)

`FakeConnectorRegistry` : `register({ descriptor, handler?, latencyMs?, failWith? })`, `invoke(capabilité, paramètres)`, `descriptors()`. Le descripteur est **validé** à l'inscription (`validateCapabilityDescriptor`) et doit être du plan `provider`. Les réponses sont des `ActionResult` normalisés : paramètre obligatoire absent → `INPUT_INVALID` ; capacité sans connecteur → `CONNECTOR_NOT_FOUND` ; échec forcé par `failWith` avec n'importe quel code de l'annexe E ; erreur du traitement → `PROVIDER_FAILED`. `retryable` suit la colonne « Nouvel essai ? » de l'annexe E.

## Tests

`yarn test` (vitest) : les tests ouvrent de vrais sockets locaux (ports libres), sans aucun service externe.
