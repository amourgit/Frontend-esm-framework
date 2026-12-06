# ADR-04 — Autorité d'activation côté serveur

- **Statut** : Accepté (partie XIII)
- **Date** : 2026-12-06
- **Tickets / références** : PM-10

## Contexte

P9 : le frontend n'est pas une barrière de sécurité.

## Décision

Le Plugin Manager (serveur, par tenant, OpenFGA) est l'autorité ; le Core affiche une projection.

## Conséquences

Test de dérive projection ↔ autorité obligatoire. Phases 3-4.

## Signature

- [ ] Validé par : ______________________  Date : ____________
