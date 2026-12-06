# ADR-06 — Scission de la façade

- **Statut** : Accepté (partie XIII)
- **Date** : 2026-12-06
- **Tickets / références** : FW-15, CO-14

## Contexte

La façade réexporte le design system : tout plugin le reçoit.

## Décision

`@egen-civitas/esm-framework/kernel` (sans UI) et `/ui`. Façade actuelle dépréciée, migration par codemod (231 fichiers).

## Conséquences

Phase 3.

## Signature

- [ ] Validé par : ______________________  Date : ____________
