---
'@egen-civitas/esm-api': minor
---

Sonde de session **configurable** : `sessionSync` rejoint le `configSchema` d'`esm-api` (`enabled` défaut `true`, `intervalMs` défaut `3000`, `pauseWhenHidden` défaut `true`). `setupApiModule()` surveille le store de config et (re)démarre la sonde à chaque changement — un `provide()` tardif ou une surcharge dans la config du consommateur est pris en compte sans redémarrage. La sonde revérifie `GET /session` périquement (onglet visible uniquement, anti-recouvrement, refresh immédiat au retour au premier plan) : une session expirée ou une déconnexion est détectée par les gardes sans attendre un rechargement ou un appel > 60 s. Les échecs sont `silent` (pas de spam `reportError` sur panne transitoire) ; `refetchCurrentUser`/`handleSessionResponse` acceptent `{ silent?: boolean }`. `startSessionAutoRefresh`/`SESSION_AUTO_REFRESH_MS` restent exportés pour une implémentation sur mesure.
