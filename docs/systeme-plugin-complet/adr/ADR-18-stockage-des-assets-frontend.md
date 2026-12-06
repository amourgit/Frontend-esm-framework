# ADR-18 — Stockage des assets frontend

- **Statut** : Proposé : à signer
- **Date** : 2026-12-06
- **Tickets / références** : PM-08

## Contexte

Dépend de l'échelle ; MinIO exclu (maintenance).

## Décision

Petite installation : volume + serveur statique. Standard : SeaweedFS (Apache-2.0). Grande échelle : Ceph RGW. Interface `AssetStore` en Go pour isoler le choix.

## Conséquences

Chemin immuable par version avec SRI quel que soit le choix.

## Signature

- [x] Validé par : Samuel NZILA (Directeur General et Fondateur de CIVITAS)  Date : 2026-12-06
