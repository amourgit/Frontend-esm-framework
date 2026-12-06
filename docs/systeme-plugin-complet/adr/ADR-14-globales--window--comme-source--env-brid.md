# ADR-14 — Globales `window` comme source `env-bridge`

- **Statut** : Accepté (XIV.3 bis)
- **Date** : 2026-12-06
- **Tickets / références** : FW-22, FW-23

## Contexte

20 globales et trois tables de pont à synchroniser à la main.

## Décision

Les globales deviennent une source de configuration lue par `esm-runtime-config` ; tables de pont générées depuis `framework-configurables.json`.

## Conséquences

Phase 1.

## Signature

- [x] Validé par : Samuel NZILA (Directeur General et Fondateur de CIVITAS)  Date : 2026-12-06
