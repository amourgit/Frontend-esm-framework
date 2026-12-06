# ADR-02 — Registre dynamique et retrait à chaud

- **Statut** : Accepté (partie XIII)
- **Date** : 2026-12-06
- **Tickets / références** : FW-01, FW-02, FW-03

## Contexte

Le registre est lu une seule fois au démarrage ; aucune app ne peut être retirée.

## Décision

Port `RegistrySource`, `registerAppDynamic`, `unregisterApp`, `reconcileRegistry`. La lecture des balises `<script>` reste la source par défaut. `window.installedModules` devient une vue du store `egen-app-registry`.

## Conséquences

Compatibilité totale ; retrait à chaud conditionné à `shutdownApp` quand `hot: true`. Phase 2.

## Signature

- [x] Validé par : Samuel NZILA (Directeur General et Fondateur de CIVITAS)  Date : 2026-12-06
