# ADR-13 — Sortie du code métier du framework

- **Statut** : Accepté ; **exécuté pour le styleguide** (framework `ec863f4`, voir [ADR-22](./ADR-22-shell-et-cli-au-core.md)) ; reste `esm-data-api` (FW-30)
- **Date** : 2026-12-06
- **Tickets / références** : FW-30, FW-31, CO-12

## Contexte

`esm-data-api` (0 usage) et des composants métier du styleguide sont dans le framework.

## Décision

`esm-data-api` quitte la façade (paquet `legacy`) ; composants métier migrent vers le `ui-kit` du Core.

## Conséquences

Phase 3.

## Signature

- [x] Validé par : Samuel NZILA (Directeur General et Fondateur de CIVITAS)  Date : 2026-12-06
