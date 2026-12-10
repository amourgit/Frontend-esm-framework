# Registre des décisions d'architecture (ADR)

Source normative : `../EGEN — Système de plugins étude technique et architecture cible.md` (parties XIII, XIV.3 bis, XV et Annexe A).

| ADR | Titre | Statut |
| --- | --- | --- |
| [ADR-01](./ADR-01-pipeline-de-politiques-de-visibilite.md) | Pipeline de politiques de visibilité | Accepté (partie XIII) |
| [ADR-02](./ADR-02-registre-dynamique-et-retrait-a-chaud.md) | Registre dynamique et retrait à chaud | Accepté (partie XIII) |
| [ADR-03](./ADR-03-axes-de-perimetre-definis-par-le-core.md) | Axes de périmètre définis par le Core | Accepté (partie XIII) |
| [ADR-04](./ADR-04-autorite-d-activation-cote-serveur.md) | Autorité d'activation côté serveur | Accepté (partie XIII) |
| [ADR-05](./ADR-05-retrait-des-contrats-d-interface-du-fram.md) | Retrait des contrats d'interface du framework | Accepté (partie XIII) |
| [ADR-06](./ADR-06-scission-de-la-facade.md) | Scission de la façade | Accepté (partie XIII) |
| [ADR-07](./ADR-07-ports-de-session-et-d-api.md) | Ports de session et d'API | Accepté (partie XIII) |
| [ADR-08](./ADR-08-fichier-de-demarrage-possede-par-le-core.md) | Fichier de démarrage possédé par le Core | Accepté (partie XIII) |
| [ADR-09](./ADR-09-chargement-actuel-conserve.md) | Chargement actuel conservé | Accepté (partie XIII) |
| [ADR-10](./ADR-10-versions-additives-uniquement.md) | Versions additives uniquement | Accepté (partie XIII) |
| [ADR-11](./ADR-11-confirmations-r2--r3--r4--r6--r7--r8--r9.md) | Confirmations R2, R3, R4, R6, R7, R8, R9, R11, R12 | Accepté (partie XIII) |
| [ADR-12](./ADR-12-configuration-unique-par--frameworkconfi.md) | Configuration unique par `FrameworkConfig`, services et rendus | Accepté (XIV.3 bis) |
| [ADR-13](./ADR-13-sortie-du-code-metier-du-framework.md) | Sortie du code métier du framework | Accepté (XIV.3 bis) |
| [ADR-14](./ADR-14-globales--window--comme-source--env-brid.md) | Globales `window` comme source `env-bridge` | Accepté (XIV.3 bis) |
| [ADR-15](./ADR-15-langage-du-plugin-manager---go.md) | Langage du Plugin Manager : Go | Accepté |
| [ADR-16](./ADR-16-moteur-de-politique-d-installation---opa.md) | Moteur de politique d'installation : OPA (Rego) | Accepté |
| [ADR-17](./ADR-17-gestion-des-cles-de-signature.md) | Gestion des clés de signature | Accepté |
| [ADR-18](./ADR-18-stockage-des-assets-frontend.md) | Stockage des assets frontend | Accepté |
| [ADR-19](./ADR-19-tableau-de-bord-d-observabilite.md) | Tableau de bord d'observabilité | Accepté |
| [ADR-20](./ADR-20-base-de-travail----main--actuel-des-deux.md) | Base de travail : `main` actuel des deux dépôts | Accepté |
| [ADR-21](./ADR-21-retrait-du-tenant.md) | Retrait du système tenant (exécuté ; [errata accepté](../ERRATA-ADR-21-tenant.md)) | Accepté |
| [ADR-22](./ADR-22-shell-et-cli-au-core.md) | Le shell, le CLI `egen` et l'UI appartiennent au Core | Constaté ; conséquences à valider |
| [ADR-23](./ADR-23-decisions-apres-reforme.md) | Décisions ouvertes après les réformes (shell, CLI, configuration) | Accepté |
| [ADR-24](./ADR-24-registre-de-services.md) | Registre de services remplaçables (FW-24) | Accepté |
| [ADR-25](./ADR-25-dimensions-generiques.md) | Dimensions génériques : conséquences sur le système de plugins | Accepté |
| [ADR-26](./ADR-26-outillage-plugin-autonome.md) | L'outillage des auteurs de plugins est un binaire Go autonome | Accepté |

Tous les ADR sont acceptés et signés, sauf ADR-22 (constat de réforme, conséquences à valider) (ADR-21 signé le 7 décembre 2026). Réserves : ADR-17 (sauvegarde et scellement d'OpenBao à industrialiser) et ADR-19 (l'exception Grafana doit rester une décision explicite). Modèle pour tout nouvel ADR : Contexte, Décision, Conséquences, Signature.
