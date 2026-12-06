# ADR-16 — Moteur de politique d'installation : OPA (Rego)

- **Statut** : Accepté
- **Date** : 2026-12-06
- **Tickets / références** : PM-04

## Contexte

Choix du moteur le plus complet et robuste : politiques testables unitairement, bundles signables, moteur embarquable en Go, journal de décision.

## Décision

OPA (Apache-2.0) embarqué comme bibliothèque Go ; politiques Rego versionnées et testées ; entrée = manifeste + signature + contexte de plateforme ; sortie = décision + raisons. CEL écarté.

## Conséquences

Courbe d'apprentissage Rego ; compensée par tests `opa test` obligatoires en CI.

## Signature

- [x] Validé par : Samuel NZILA (Directeur General et Fondateur de CIVITAS)  Date : 2026-12-06
