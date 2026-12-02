# Référence des capacités du protocole EGEN embarqué

> **Fichier généré** depuis `CAPABILITIES` (`esm-embed-protocol`). Ne pas modifier à la main : `yarn workspace @egen-civitas/esm-embed-protocol docs:generate`.

Protocole : **2** · Capacités : **11**

## Résumé

| Capacité | Version | Grant par défaut | Méthodes | Événements | Listes de grant |
|---|---|---|---|---|---|
| [`tenant`](#tenant) | 1 | oui | `get` | `change` | — |
| [`locale`](#locale) | 1 | oui | `get`, `set`, `fallbackChain` | `change` | — |
| [`navigation`](#navigation) | 1 | oui | `report`, `navigate`, `current`, `exists`, `back`, `canGoBack`, `intent`, `notFound`, `setTitle`, `resize` | `goto` | — |
| [`events`](#events) | 1 | non | `publish` | *(dynamiques)* | `publish`, `subscribe` |
| [`notifications`](#notifications) | 1 | non | `show`, `dismiss` | `closed` | — |
| [`dialogs`](#dialogs) | 1 | non | `confirm`, `alert` | — | — |
| [`flags`](#flags) | 1 | non | `isEnabled` | `change` | `names` |
| [`config`](#config) | 1 | oui | `get`, `environment` | `change` | — |
| [`telemetry`](#telemetry) | 1 | oui | `log`, `metric`, `error`, `trace`, `health` | — | — |
| [`extensions`](#extensions) | 1 | non | `list` | *(dynamiques)* | `discover`, `contribute` |
| [`lifecycle`](#lifecycle) | 1 | oui | `ready`, `canLeave`, `closing` | `visibility`, `focus` | — |

## tenant

- Version : 1
- Accordée par défaut : oui (lecture sans risque)

| Méthode | Sens |
|---|---|
| `tenant.get` | app → hôte |

Événements : `change`

## locale

- Version : 1
- Accordée par défaut : oui (lecture sans risque)

| Méthode | Sens |
|---|---|
| `locale.get` | app → hôte |
| `locale.set` | app → hôte |
| `locale.fallbackChain` | app → hôte |

Événements : `change`

## navigation

- Version : 1
- Accordée par défaut : oui (lecture sans risque)

| Méthode | Sens |
|---|---|
| `navigation.report` | app → hôte |
| `navigation.navigate` | app → hôte |
| `navigation.current` | app → hôte |
| `navigation.exists` | app → hôte |
| `navigation.back` | app → hôte |
| `navigation.canGoBack` | app → hôte |
| `navigation.intent` | app → hôte |
| `navigation.notFound` | app → hôte |
| `navigation.setTitle` | app → hôte |
| `navigation.resize` | app → hôte |

Événements : `goto`

## events

- Version : 1
- Accordée par défaut : non (approbation requise)

| Méthode | Sens |
|---|---|
| `events.publish` | app → hôte |

Événements : — + sujets dynamiques filtrés par le grant

| Liste de grant | Comparaison | Valeur par défaut |
|---|---|---|
| `publish` | pattern | *(vide)* |
| `subscribe` | pattern | *(vide)* |

## notifications

- Version : 1
- Accordée par défaut : non (approbation requise)

| Méthode | Sens |
|---|---|
| `notifications.show` | app → hôte |
| `notifications.dismiss` | app → hôte |

Événements : `closed`

## dialogs

- Version : 1
- Accordée par défaut : non (approbation requise)

| Méthode | Sens |
|---|---|
| `dialogs.confirm` | app → hôte |
| `dialogs.alert` | app → hôte |

## flags

- Version : 1
- Accordée par défaut : non (approbation requise)

| Méthode | Sens |
|---|---|
| `flags.isEnabled` | app → hôte |

Événements : `change`

| Liste de grant | Comparaison | Valeur par défaut |
|---|---|---|
| `names` | exact | *(vide)* |

## config

- Version : 1
- Accordée par défaut : oui (lecture sans risque)

| Méthode | Sens |
|---|---|
| `config.get` | app → hôte |
| `config.environment` | app → hôte |

Événements : `change`

## telemetry

- Version : 1
- Accordée par défaut : oui (lecture sans risque)

| Méthode | Sens |
|---|---|
| `telemetry.log` | app → hôte |
| `telemetry.metric` | app → hôte |
| `telemetry.error` | app → hôte |
| `telemetry.trace` | app → hôte |
| `telemetry.health` | app → hôte |

## extensions

- Version : 1
- Accordée par défaut : non (approbation requise)

| Méthode | Sens |
|---|---|
| `extensions.list` | app → hôte |

Événements : — + sujets dynamiques filtrés par le grant

| Liste de grant | Comparaison | Valeur par défaut |
|---|---|---|
| `discover` | slot | *(vide)* |
| `contribute` | slot | *(vide)* |

## lifecycle

- Version : 1
- Accordée par défaut : oui (lecture sans risque)

| Méthode | Sens |
|---|---|
| `lifecycle.ready` | app → hôte |
| `lifecycle.canLeave` | hôte → app (rappel) |
| `lifecycle.closing` | hôte → app (rappel) |

Événements : `visibility`, `focus`

## Limites par défaut

| Limite | Valeur |
|---|---|
| `maxMessageBytes` | 262144 |
| `requestsPerSecond` | 100 |
| `callTimeoutMs` | 10000 |
| `maxSubscriptions` | 100 |
| `eventsPerSecond` | 1000 |
| `handshakeTimeoutMs` | 5000 |
| `pingIntervalMs` | 30000 |

## Codes d'erreur

`DENIED`, `UNKNOWN_CAPABILITY`, `UNKNOWN_METHOD`, `INVALID_ARGS`, `TIMEOUT`, `RATE_LIMITED`, `TOO_LARGE`, `CLOSED`, `INTERNAL`, `NOT_FOUND`, `CANCELLED`, `QUOTA_EXCEEDED`, `UNSUPPORTED_IN_MODE`

## Capacités volontairement absentes

| Capacité | Raison |
|---|---|
| `session` | l'identité ne vient pas du Core : l'app obtient son jeton auprès de Keycloak (OIDC) |
| `auth` | l'authentification ne vient pas du Core : l'app obtient son jeton auprès de Keycloak (OIDC) |
| `permissions` | les droits sont portés par le jeton et le backend de l'app, pas par le Core |
| `theme` | le thème vient de sa source (service de thèmes), pas du Core |
| `api` | l'app appelle ses backends avec son propre jeton Keycloak ; le Core ne relaie pas d'appels authentifiés |
