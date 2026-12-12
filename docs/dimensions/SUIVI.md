# Suivi — système de dimensions

Reprise : lire `ARCHITECTURE.md`, puis ce fichier. Mettre à jour à chaque étape, avant de pousser.

## Framework
- [x] D1 Pipeline de visibilité neutre (`esm-extensions`) : extensions, pages, modals
- [x] D2 Paquet `@egen-civitas/esm-dimensions` : modèle, versions, surcharges, hiérarchie, registre
- [x] D3 Contexte actif, visibilité, store, ports, commandes d'administration
- [x] D4 Façade `esm-framework`, mocks, changeset, chaîne complète verte
- [x] D5 Publication npm : `esm-dimensions` 0.1.0, `esm-framework` 8.1.0 (PR de release #228, fusionnée par le propriétaire)

## Core
- [x] C1 `yarn deps:egen` ; nouvelle app `esm-dimensions-app` (démarrage, configuration système, sélecteurs)
- [x] C2 Navigation, fil d'Ariane et panneau latéral lisent le contexte de dimensions ; plus aucun filtrage local
- [x] C3 `routes.json` : `meta.dimensions` ; app « Sites » rebranchée sur les instances
- [x] C4 Administration (templates, versions, instances, affectations, réglages) : page `/dimensions` du Core, composants `@egen/ui-kit`
- [x] C5 Suppression totale : `esm-spaces-sites-app`, `EGEN_CTX_*`, `tools/ctx-env.mjs`, stores `egen-spaces-sites`
      et `egen-contribution-context`, `docs/architecture-espace-site`
- [x] C6 Retrait des types `Window.egenCtx*`, du préfixe `EGEN_CTX_`, de `workspaces`, `NAV_ALL_WORKSPACES` et `isNavEntryInWorkspace` (changement cassant : versions majeures)
- [x] D6 Dimension dans l'adresse (`scope.ts`, `ScopePort`, `access`/`slug` d'instance, `verify`)

## Décisions
- 2026-12-12 — La dimension fait partie de la base du SPA ; en changer recharge la page. `?dim.*` retiré.
- 2026-12-11 — Les apps ne déclarent AUCUNE dimension (elles ne connaissent pas les identifiants). Placement par défaut : la dimension
  par défaut ; seule l'administration déplace une app (affectation par app ou par contribution). `declarations` : faux par défaut.
- 2026-12-11 — Réglages modifiables à chaud (`updateSettings`) ; le socle d'infrastructure est une couche `preset` d'affectations « partout ».
- 2026-12-09 — Hiérarchie : tout template peut être parent (la règle « le parent d'une cascade est figé » est levée,
  elle interdisait Pays → Région → Ville).
- 2026-12-09 — Plus d'interrupteur `EGEN_CTX_MODE` : le défaut système rend le moteur neutre sans configuration.
- 2026-12-09 — Aucune variable d'environnement obligatoire : un déploiement sans réglage démarre toujours.
- 2026-12-09 — Politique de visibilité en erreur : la contribution concernée est masquée (réglable).
- 2026-12-09 — Désactiver ou supprimer l'instance par défaut est refusé : désigner d'abord un autre défaut.

## À faire ensuite
- [ ] P1 Core : écran « Applications » (placer une app ou une contribution), réglages modifiables, socle d'infrastructure, suppression de `meta.dimensions`
      dans les routes (dépend de la publication du framework).
- [ ] S1 Adaptateur de persistance SERVEUR (port `persistence`) : les changements d'administration ne sont aujourd'hui conservés
      qu'en mémoire ou dans le navigateur ; le bloc « Appliquer à tous » de l'onglet Réglages est le contournement. Dépend d'une API.
- [ ] S2 Alimenter les affectations depuis le Registre des plugins (ADR-25, D2).

## Limites connues
- La persistance fournie est mémoire ou navigateur ; l'adaptateur serveur sera un port branché par le Core.
- Les droits sont refusés par défaut : le Core branche le port `access` sur les privilèges de session (`dimensions.admin`).
- Les fenêtres « workspaces » du framework ne passent pas par le pipeline de visibilité (leur interface vit au Core).
