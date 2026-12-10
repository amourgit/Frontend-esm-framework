# ADR-03 — Axes de périmètre définis par le Core

- **Statut** : Accepté ; amendé par [ADR-21](./ADR-21-retrait-du-tenant.md) (plus de tenant), puis **remplacé dans sa forme** par [ADR-25](./ADR-25-dimensions-generiques.md) : les axes sont des templates de dimensions définis par l'organisation, plus des niveaux espace et site
- **Date** : 2026-12-06
- **Tickets / références** : FW-05, CO-02, CO-03

## Contexte

Un autre projet bâti sur le framework peut avoir d'autres axes.

## Décision

L'espace et le site sont les axes de périmètre, définis par le Core ; l'instance est le niveau implicite le plus haut (ADR-21).

## Conséquences

Les politiques du Core remplacent le filtrage local de la navigation. Phase 3.

## Signature

- [x] Validé par : Samuel NZILA (Directeur General et Fondateur de CIVITAS)  Date : 2026-12-06
