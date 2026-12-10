# @egen-civitas/esm-runtime-config

Configuration d'exécution du framework (ADR-12, ADR-14). Le Core configure, surcharge ou remplace ; le framework ne contient aucune valeur décidable par le Core. **Aucune dépendance.**

## Priorité des sources (règle C3)

Du plus fort au plus faible : `core-code` > `core-runtime` > `env-bridge` > valeur par défaut. Le résultat ne dépend pas de l'ordre des appels. `getEffectiveConfiguration()` indique, pour chaque clé, la valeur retenue et sa source.

## API

| Fonction | Rôle |
| --- | --- |
| `configureFramework(partial, { source? })` | Applique des valeurs. **Atomique** : une clé inconnue ou invalide lève une erreur et rien n'est appliqué. |
| `getFrameworkConfig()` | Configuration effective, gelée en profondeur. |
| `getEffectiveConfiguration()` | Pour chaque clé : valeur, source, caractère dynamique. |
| `onFrameworkConfigChange(path, fn)` | Notification des changements effectifs ; retourne le désabonnement. |
| `lockFrameworkConfig()` | Verrouille les clés **statiques** (règle C4) ; les clés **dynamiques** restent modifiables. Idempotent. |
| `createConfigStore(defs)` | Fabrique de magasin isolé, pour les tests et les outils. |

Une tentative tardive sur une clé statique est refusée et journalisée (`console.error`), sans interrompre l'application.

## Ajouter une clé (règle C1)

Une constante en dur du framework devient une clé : ajouter une ligne dans `src/keys.ts` (chemin, type, **défaut identique à la valeur historique**, caractère dynamique, paquet propriétaire, version d'apparition), puis lire la valeur par `getFrameworkConfig()`. Le test `defaults-unchanged` (`singleton.test.ts`) fige les défauts.

## Liste publiée des clés (règle C5)

`framework-configurables.json` (exporté par le paquet) liste chaque clé : chemin, type, défaut, caractère dynamique, paquet propriétaire, version d'apparition, et `guarded`. Il est **généré** depuis `src/keys.ts`, commité, et le test `configurables-file-in-sync` échoue s'il n'est plus à jour.

```bash
yarn workspace @egen-civitas/esm-runtime-config generate        # régénère (build puis écriture)
yarn workspace @egen-civitas/esm-runtime-config generate:check  # échoue si le fichier n'est pas à jour
```

Les ponts de build, le CLI et `serve-prod` dériveront leurs tables de ce fichier (FW-23) : aucune table écrite à la main.

## Pont d'environnement (FW-22, ADR-14, ADR-23)

Un shell définit des globales `window` avant de lancer l'application (`offlineEnabled`, `serviceWorkerEnabled`, `egenDevNoAuth`, `spaEnv`…). Elles restent fonctionnelles pour n'importe quel shell (le shell du Core comme un shell npm `^5`), mais les paquets du framework ne les lisent plus directement : ils lisent `getFrameworkConfig()`.

| Clé | Globale | Conversion | Défaut |
| --- | --- | --- | --- |
| `offline.enabled` | `offlineEnabled` | `truthy` (comme `if (window.x)`) | `false` |
| `offline.serviceWorker.enabled` | `serviceWorkerEnabled` | `truthy` | `false` |
| `dev.authBypass` | `egenDevNoAuth` | `strict-true` (comme `=== true`) | `false` |
| `dev.environment` | `spaEnv` | `environment` : seule la valeur `development` donne `development` | `production` |
| `paths.spaBase` | `spaBase` | `string` : valeur brute, **sans** `/` final garanti | `/` |
| `paths.apiBase` | `egenBase` | `string` | `null` (absente : `egenFetch` lève une erreur explicite) |
| `platform.target` | `egenTarget` | `target` : `android` et `ios` conservés, toute autre valeur vaut `web` | `web` |

**Hors configuration** (ADR-23, D3) : `getEgenSpaBase()` est une **fonction fournie par le shell** (valeur dérivée avec un `/` final, surchargée par les tests) ; elle relève du contrat de shell et n'est pas migrée. `window.egenHostBridge` est un objet de fonctions natives : le magasin le gèlerait en profondeur et casserait le handshake, il est donc lu par l'accesseur de capacité `getHostBridgeObject()`, qui ne copie ni ne gèle rien. `installedModules` relève du registre (FW-01/FW-02).

Fonctionnement : la synchronisation est **paresseuse et idempotente**. Chaque lecture publique compare les globales à la dernière valeur vue et ne réapplique que ce qui a changé ; une globale qui disparaît fait retomber la clé sur son défaut ; une valeur inconvertible est journalisée sans lever d'erreur. La valeur posée par le Core (`configureFramework`) reste prioritaire (règle C3). Après `lockFrameworkConfig()`, une globale qui change sur une clé statique est refusée et journalisée (règle C4). La table de pont fait partie des définitions de clés (`bridge` dans `keys.ts`) et figure dans `framework-configurables.json`.

**Dépendance** : les paquets qui lisent la configuration déclarent `@egen-civitas/esm-runtime-config` en dépendance de pair `>=0.2.0 <1.0.0`. Les évolutions du paquet sont additives (ADR-10) : une montée mineure ne doit pas forcer de version majeure chez les consommateurs.

## Services remplaçables (FW-24, ADR-24)

Les valeurs ne suffisent pas : le Core doit aussi pouvoir **remplacer ou envelopper un comportement**. Un service est un objet défini par le framework avec une implémentation par défaut.

```ts
import { getService, overrideService } from '@egen-civitas/esm-runtime-config';
import { authorizationService } from '@egen-civitas/esm-api';

// envelopper : garder le défaut et changer une règle
const undo = overrideService(authorizationService, (previous) => ({
  ...previous,
  isSuperUser: (user) => user.roles.some((role) => role.display === 'Administrateur'),
}), { by: 'noyau' });

// remplacer : fournir tout l'objet
overrideService('session', { fetchSession: () => maSession() });

undo(); // retour à l'état précédent
```

| Fonction | Rôle |
| --- | --- |
| `defineService(id, defaut)` | Définit un service (utilisé par les paquets du framework). L'identifiant est unique. |
| `getService(token ou id)` | Implémentation effective. À appeler **à chaque usage**, sans la conserver. |
| `overrideService(token ou id, impl ou (previous) => impl, { by })` | Remplace, ou enveloppe si `impl` est une fonction. Retourne l'annulation (idempotente). |
| `listServices()` | Services définis, avec `overridden` et l'auteur (`by`) de la dernière surcharge. |

**Règles.** Une implémentation est toujours un **objet** (jamais une fonction) : c'est ce qui rend « fonction = enveloppe » sans ambiguïté. Les surcharges s'empilent dans l'ordre des appels ; annuler une couche intermédiaire reconstruit la chaîne. À la pose, une enveloppe qui lève ou ne retourne pas un objet est **refusée** et l'état reste inchangé ; lors d'une reconstruction, une couche devenue invalide est ignorée et journalisée. Une surcharge est permise à tout moment, y compris après `lockFrameworkConfig()` (le verrou ne concerne que les clés statiques).

**Services du framework** (FW-24, dans `@egen-civitas/esm-api`) : `session` (lecture de la session), `authorization` (droits : super-utilisateur et privilèges, à ne pas confondre avec `AuthorizationProvider`, le fournisseur de l'en-tête `Authorization`), `http.transport` (envoi de la requête, par défaut `window.fetch` résolu à chaque appel).

## Garde-fous (FW-21)

- **`@egen-civitas/framework/configurables-complete`** (ESLint) : signale toute valeur en dur égale au défaut d'une clé `guarded` (chemin, en-tête, identifiant), ou commençant par ce défaut suivi de `/` ou `?`. Elle s'étend seule quand une clé est ajoutée. Exceptions : tests, mocks, E2E, `keys.ts`, et une **liste de dette** dans `.eslintrc` (fichiers encore à migrer ; on ne l'allonge jamais). Limite assumée : un défaut banal comme `warn` ne se détecte pas par sa valeur ; cela relève de la revue.
- **`@egen-civitas/framework/no-direct-globals`** (ESLint) : interdit `window.<globale>` pour toute globale déclarée dans la table de pont, plus `egenHostBridge`, hors d'`esm-runtime-config`, des tests et des mocks. La liste vient du JSON généré : une clé avec pont étend le contrôle sans modifier la règle.
- **`no-business-code`** (`scripts/check-no-business-code.mjs`) : aucun mot métier dans le code du framework. Il fonctionne en **cliquet** : une baseline enregistre les occurrences historiques ; le contrôle échoue dès qu'une occurrence est ajoutée, et `--update` ne sait que la baisser.

## État

Contrat partiel : seules les clés dont le défaut a été vérifié dans le code existant figurent dans `FrameworkConfig`. Les autres arrivent avec leur migration (FW-22 et suivants). Le paquet n'est pas encore réexporté par `@egen-civitas/esm-framework` : la façade l'exposera à sa première version publiée (FW-32).
