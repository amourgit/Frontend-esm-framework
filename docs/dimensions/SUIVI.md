# Suivi — système de dimensions

Reprise : lire `ARCHITECTURE.md`, puis ce fichier. Mettre à jour à chaque étape, avant de pousser.

## Framework
- [x] D1 Pipeline de visibilité neutre (`esm-extensions`) : extensions, pages, modals
- [x] D2 Paquet `@egen-civitas/esm-dimensions` : modèle, versions, surcharges, hiérarchie, registre
- [x] D3 Contexte actif, visibilité, store, ports, commandes d'administration
- [x] D4 Façade `esm-framework`, mocks, changeset, chaîne complète verte
- [ ] D5 Publication npm (fusion de la PR « chore: release packages » par le propriétaire)

## Core (après D5)
- [ ] C1 `yarn deps:egen` ; nouvelle app `esm-dimensions-app` (démarrage, configuration système, sélecteurs)
- [ ] C2 Navigation, fil d'Ariane et panneau latéral lisent le contexte de dimensions ; plus aucun filtrage local
- [ ] C3 `routes.json` : `meta.dimensions` ; app « Sites » rebranchée sur les instances
- [ ] C4 Administration (templates, versions, instances, affectations, réglages)
- [ ] C5 Suppression totale : `esm-spaces-sites-app`, `EGEN_CTX_*`, `tools/ctx-env.mjs`, stores `egen-spaces-sites`
      et `egen-contribution-context`, `docs/architecture-espace-site`
- [ ] C6 Retrait des types `Window.egenCtx*` et du préfixe `EGEN_CTX_` du framework (après C5)

## Décisions
- 2026-12-09 — Hiérarchie : tout template peut être parent (la règle « le parent d'une cascade est figé » est levée,
  elle interdisait Pays → Région → Ville).
- 2026-12-09 — Plus d'interrupteur `EGEN_CTX_MODE` : le défaut système rend le moteur neutre sans configuration.
- 2026-12-09 — Aucune variable d'environnement obligatoire : un déploiement sans réglage démarre toujours.
- 2026-12-09 — Politique de visibilité en erreur : la contribution concernée est masquée (réglable).
- 2026-12-09 — Désactiver ou supprimer l'instance par défaut est refusé : désigner d'abord un autre défaut.

## Limites connues (à traiter dans les étapes suivantes)
- La persistance fournie est mémoire ou navigateur ; l'adaptateur serveur sera un port branché par le Core.
- Les droits sont refusés par défaut : le Core doit brancher le port `access` (privilèges de session).
- Les fenêtres « workspaces » du framework ne passent pas par le pipeline de visibilité (leur interface vit au Core).
