# ADR-07 — Ports de session et d'API

- **Statut** : Accepté (partie XIII)
- **Date** : 2026-12-06
- **Tickets / références** : FW-11, FW-12

## Contexte

Le modèle de session et `restBaseUrl` sont hérités d'OpenMRS.

## Décision

`configureApi`, `getRestBaseUrl()`, `Session<TUser>`, prédicat de super-utilisateur remplaçable, `createScopedApi`. Valeurs actuelles conservées comme défauts dépréciés.

## Conséquences

Phase 3.

## Signature

- [x] Validé par : Samuel NZILA (Directeur General et Fondateur de CIVITAS)  Date : 2026-12-06
