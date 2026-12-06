---
'@egen-civitas/esm-runtime-config': minor
---

Nouveau paquet `esm-runtime-config` (FW-20) : configuration d'exécution du framework avec clés typées et valeurs par défaut, priorité déterministe des sources, validation atomique, verrouillage des clés statiques, notifications pour les clés dynamiques et rapport de configuration effective. Aucune dépendance. Contrat initial : quatre clés (`paths.restBase`, `paths.themeEndpoint`, `paths.themeAppliedEndpoint`, `http.suppressAuthChallengeHeader`) dont les défauts reproduisent les valeurs actuelles.
