# ADR-12 — Configuration unique par `FrameworkConfig`, services et rendus

- **Statut** : Accepté (XIV.3 bis)
- **Date** : 2026-12-06
- **Tickets / références** : FW-20 à FW-29

## Contexte

Le Core doit pouvoir tout configurer sans modifier le framework.

## Décision

Seule voie de configuration : clés de `FrameworkConfig`, `overrideService`, `overrideRenderer` ; priorité C3 ; verrouillage C4 ; liste publiée C5.

## Conséquences

Toute nouvelle option passe par une clé ou un service. Phase 1.

## Signature

- [x] Validé par : Samuel NZILA (Directeur General et Fondateur de CIVITAS)  Date : 2026-12-06
