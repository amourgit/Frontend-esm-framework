# ADR-03 — Axes de périmètre définis par le Core

- **Statut** : Accepté (partie XIII), amendé par [ADR-21](./ADR-21-retrait-du-tenant.md) : plus d'axe tenant, chaîne espace → site
- **Date** : 2026-12-06
- **Tickets / références** : FW-05, CO-02, CO-03

## Contexte

Un autre projet bâti sur le framework peut avoir d'autres axes.

## Décision

Le tenant est un axe serveur ; espace et site sont des axes d'affichage, tous définis par le Core.

## Conséquences

Les politiques du Core remplacent le filtrage local de la navigation. Phase 3.

## Signature

- [x] Validé par : Samuel NZILA (Directeur General et Fondateur de CIVITAS)  Date : 2026-12-06
