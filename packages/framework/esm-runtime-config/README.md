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

## État

Contrat partiel : seules les clés dont le défaut a été vérifié dans le code existant figurent dans `FrameworkConfig`. Les autres arrivent avec leur migration (FW-22 et suivants). Le paquet n'est pas encore réexporté par `@egen-civitas/esm-framework` : la façade l'exposera à sa première version publiée (FW-32).
