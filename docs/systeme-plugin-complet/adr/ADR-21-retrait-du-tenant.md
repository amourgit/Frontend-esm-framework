# ADR-21 — Retrait du système tenant

- **Statut** : Accepté, **signé** et **exécuté** (décision de l'équipe du 6 décembre 2026, confirmée le 7 décembre ; retrait réalisé par l'équipe, voir « Mise à jour »)
- **Date** : 2026-12-06
- **Amende** : ADR-03, ADR-04 (et la mention « par tenant » de PM-02, PM-10, XIV.5)
- **Tickets / références** : FW-05, FW-22, FW-23, CO-02, CO-03, PM-02, PM-10

## Contexte

Le système tenant (`esm-tenant`, en-tête `X-Tenant-ID`, globales `egenTenant*`) va être **supprimé définitivement** du framework. La suppression sera faite plus tard par une autre personne ; d'ici là, il ne doit pas gêner le travail du système de plugins. Le framework possède déjà un mode natif `off` (`EGEN_TENANT_MODE=off`, défaut quand rien n'est défini) : aucun tenant résolu, aucun en-tête envoyé.

## Décision

1. **Pour ce travail, le tenant n'existe pas.** La chaîne de périmètre devient **espace → site** (ADR-03 amendé : plus d'axe « tenant »). *(Depuis, les niveaux fixes ont été remplacés par des dimensions génériques : ADR-25.)*
2. **Désactivation par l'environnement, pas par le code** : `EGEN_TENANT_MODE=off` dans l'environnement de développement du Core (`.env.development`) ; les autres variables `EGEN_TENANT_*` sont neutralisées. Le code de `esm-tenant` n'est pas modifié ici : sa suppression est un chantier distinct.
3. **Aucune nouvelle dépendance au tenant** : pas de clé `tenant.*` dans `FrameworkConfig` (FW-20), pas de pont `egenTenant*` dans `esm-runtime-config` (FW-22/FW-23), pas de politique de visibilité ou d'activation indexée sur le tenant. Le test « aucun mot métier » n'a donc pas à exempter `esm-runtime-config` pour le mot « tenant ».
4. **Autorité d'activation (ADR-04 amendé)** : le Plugin Manager reste l'autorité côté serveur, mais l'activation n'est plus « par tenant » : elle est **globale à l'instance**, puis restreinte par espace et par site. Le modèle de données (PM-02), le modèle d'autorisation OpenFGA (XIV.5) et les tests A1 à A8 sont à **réécrire sans l'axe tenant** avant la phase 4.

## Conséquences

- La phase 1 n'est pas impactée (le tenant n'y est plus un sujet).
- Les phases 3 et 4 : retirer l'axe tenant des spécifications avant implémentation (CO-02, CO-03, PM-02, PM-10, XIV.5). À traiter dans une révision du document d'architecture ; tant qu'elle n'est pas faite, les passages « par tenant » du document **ne font pas foi**.
- Les apps du Core appellent encore `getTenantId`, `tenantHeaders`, etc. : elles fonctionnent en mode `off` (aucun tenant, objets vides). Leur nettoyage fait partie de la suppression future.
- Risque : une personne réactivant `multi` ou `single` dans un autre environnement ferait réapparaître le comportement ; la suppression définitive lève ce risque.

## Mise à jour : retrait exécuté

La suppression prévue en décision 2 a été **réalisée par l'équipe** (commits `59b3f83` et `cfaa0d4`) : paquet `esm-tenant`, `X-Tenant-ID`, globales `egenTenant*`, pont de build, capacité « tenant » de l'embarquement, visibilité de script `tenant` devenue `instance`, champ `tenantId` du thème écarté. Le principe retenu est **une instance EGEN dédiée par organisation**. En conséquence :

- le mode `off` et la neutralisation par l'environnement (décision 2) ne sont plus nécessaires dans le framework ; la variable `EGEN_TENANT_MODE` du `.env.development` du Core doit disparaître avec le reste (à vérifier côté Core) ;
- le test `no-business-code` interdit désormais « tenant » **partout** (le paquet n'existe plus) ; sa baseline est passée de 763 à 561 occurrences, dont 30 « tenant » (notes de migration et gestion d'un champ hérité) ;
- les passages « par tenant » du document d'architecture ne font pas foi : voir l'[errata](../ERRATA-ADR-21-tenant.md), ticket par ticket, **accepté par l'équipe** (hiérarchie instance → espace → site ; sujets d'événements et comptes NATS par plugin confirmés).

## Principe

**La logique tenant n'existe plus nulle part dans le système** : ni dans le framework, ni dans le Core, ni dans le Plugin Manager et ses outils. Toute nouvelle mention (code, configuration, API, modèle d'autorisation, événement) est un défaut, sauf la documentation du retrait lui-même.

## Signature

- [x] Validé par : l'équipe EGEN (décision orale)  Date : 2026-12-07
