# ADR-08 — Fichier de démarrage possédé par le Core

- **Statut** : Accepté (partie XIII)
- **Date** : 2026-12-06
- **Tickets / références** : FW-13, CO-01

## Contexte

Chaque option du Core exige aujourd'hui une version du framework.

## Décision

`createShell({ config, services, renderers, hooks })` appelé depuis le Core. Le pont `EGEN_*` reste pour les cas simples.

## Conséquences

Phase 2.

## Signature

- [ ] Validé par : ______________________  Date : ____________
