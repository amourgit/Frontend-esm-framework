# ADR-05 — Retrait des contrats d'interface du framework

- **Statut** : Accepté (partie XIII)
- **Date** : 2026-12-06
- **Tickets / références** : FW-06

## Contexte

`TOPBAR_NAV_SLOT`, `NavEntryMeta`, menus, etc. sont des choix d'interface du Core.

## Décision

Déplacer vers le Core ou `esm-extensions-ui`, avec deux versions mineures et six mois de dépréciation. Aucun slot n'est renommé.

## Conséquences

Impact mesuré très faible (1 fichier par export). Phase 3.

## Signature

- [x] Validé par : Samuel NZILA (Directeur General et Fondateur de CIVITAS)  Date : 2026-12-06
