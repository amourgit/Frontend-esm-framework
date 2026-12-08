# ADR-04 — Autorité d'activation côté serveur

- **Statut** : Accepté (partie XIII), amendé par [ADR-21](./ADR-21-retrait-du-tenant.md) : activation globale à l'instance, restreinte par espace et par site
- **Date** : 2026-12-06
- **Tickets / références** : PM-10

## Contexte

P9 : le frontend n'est pas une barrière de sécurité.

## Décision

Le Plugin Manager (serveur, à l'échelle de l'instance, OpenFGA) est l'autorité ; le Core affiche une projection.

## Conséquences

Test de dérive projection ↔ autorité obligatoire. Phases 3-4.

## Signature

- [x] Validé par : Samuel NZILA (Directeur General et Fondateur de CIVITAS)  Date : 2026-12-06
