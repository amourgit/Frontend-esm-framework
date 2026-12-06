# ADR-01 — Pipeline de politiques de visibilité

- **Statut** : Accepté (partie XIII)
- **Date** : 2026-12-06
- **Tickets / références** : FW-05

## Contexte

Le framework doit rester neutre : il ne peut pas connaître les axes de périmètre du Core.

## Décision

Adopter un pipeline `registerVisibilityPolicy` évalué après les contrôles existants (ET logique, échec fermé, synchrone). Aucune notion de plugin, tenant, espace ou site dans le framework.

## Conséquences

Toute règle d'affichage du Core (navigation, pages, extensions, modals) passe par ce pipeline. Phase 1-2.

## Signature

- [x] Validé par : Samuel NZILA (Directeur General et Fondateur de CIVITAS)  Date : 2026-12-06
