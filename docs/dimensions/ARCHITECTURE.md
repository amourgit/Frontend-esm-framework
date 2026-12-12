# Système de dimensions — architecture (fait foi)

Remplace TOUT le modèle précédent « Espace / Site » (Core : `docs/architecture-espace-site`, abandonné).
`Espaces`, `Sites`, `Pays`… ne sont plus des notions du code : ce sont des **templates** créés par l'organisation.

## 1. Les quatre objets

| Objet | Rôle | Exemple |
| --- | --- | --- |
| **Template** | Un axe d'organisation, au nom général | `spaces` « Espaces », `sites` « Sites » |
| **Version de template** | Toute la configuration : comportement, parent, limites, champs, surcharges permises, affichage | `sites@1.0.0` |
| **Instance** | Une valeur concrète créée à partir d'UNE version | « Europe », « Paris », « Bâtiment A » |
| **Contexte actif** | Une instance choisie par template ; il gouverne le montage et l'affichage | { spaces: europe, sites: paris } |

## 2. Règles

1. **Comportement** d'une version : `flat` (liste) ou `tree` (instances imbriquées, profondeur illimitée sauf `limits.maxDepth`).
2. **Hiérarchie** : une version déclare au plus un `parent` (un autre template). L'ordre et le niveau sont CALCULÉS
   (jamais saisis). N'importe quel template peut être parent (flat ou tree) : seuls les cycles sont interdits.
3. **Versions** : `draft` (modifiable) → `published` (immuable) → `deprecated` (utilisable, déconseillée). Une instance
   garde la version exacte utilisée.
4. **Surcharges** : une version définit des champs typés et une politique `allowOverride`, `lockedFields`, `requiredFields`.
5. **Parent d'une instance** : `parentId` désigne soit une instance du même template (`tree`), soit une instance du
   template parent. Le « rattachement hiérarchique » d'une instance est le premier ancêtre du template parent.
6. **Contexte actif** : pour chaque template (dans l'ordre calculé) : candidats URL > courant > mémoire > défaut >
   premier ; seuls les candidats rattachés à l'instance active du template parent sont valides.
7. **Placement : décidé par l'administration, jamais par les apps.** Une app ne connaît pas les identifiants des instances
   (elles n'existent pas encore quand elle est écrite) : elle ne déclare RIEN. Toute app est placée automatiquement dans la
   **dimension par défaut** ; seule l'administration la déplace, à chaud, par une **affectation** :
   - la clé est le nom de l'app (`@egen/esm-home-app`, toute l'app) ou `module/nom` (une contribution, prioritaire) ;
   - la valeur est une liste d'identifiants d'INSTANCES (`*` : partout) ;
   - plusieurs instances d'un même template : OU ; plusieurs templates : ET ;
   - portée `subtree` (défaut) : visible aussi dans les descendants ; `self` : l'instance exacte ;
   - sans affectation : dimension par défaut (réglage `undeclared`) ;
   - `meta.dimensions` écrit par une app n'est lu que si l'administration active le réglage `declarations` (faux par défaut).
8. **Défaut système** : le template `default` et son instance `default` existent toujours. Le système ne peut donc
   pas planter faute de configuration, et le branchement complet est testable sans rien configurer. Dès qu'une
   organisation définit ses propres templates racines avec des instances, le défaut système s'efface.
9. **Au-dessus de tout** : la visibilité est un pipeline du framework (`esm-extensions`), appliqué aux extensions,
   aux pages et aux modals. Le système de dimensions y enregistre sa politique ; les apps ne filtrent rien.
10. La visibilité n'est PAS une sécurité : les droits réels sont appliqués par le serveur.

## 3. Deux configurations, à ne pas confondre

- **Métier** (données) : templates, versions, instances, affectations. Couches fusionnées, de la plus basse à la plus
  haute : `system < preset < config < persisted < admin`.
- **Système** (comportement du moteur) : réglages (`settings`) et **ports** remplaçables par le consommateur : URL,
  mémoire, persistance, résolution du contexte, règle de visibilité, contrôle des droits.
  Les réglages se changent **à chaud** par la commande `updateSettings` (couche `admin`, qui prime sur la configuration ;
  `null` retire la clé). Seuls `locked` (verrou) et ce que le déploiement fixe (privilège, stockage) ne se changent pas à chaud.
- **Socle d'infrastructure** : le consommateur fournit une couche `preset` qui place « partout » (`*`) ce qui ne doit jamais
  disparaître (barre du haut, connexion, page introuvable…). C'est une affectation comme une autre : l'administration la voit
  et peut la changer.

## 4. Qui fait quoi, dans quel ordre

```
Core: createDimensionSystem({ sources, settings, ports }) → start()
  1. le moteur fusionne les couches, valide, corrige (jamais d'exception) → registre + anomalies
  2. il résout le contexte actif (URL > mémoire > défaut), l'écrit dans le store `egen-dimension-context`
  3. il enregistre la politique de visibilité → les extensions / pages / modals sont recalculées
Utilisateur: select('sites', 'lyon') → store → URL + mémoire → invalidateVisibility() → l'écran suit
Admin: execute(commande) → droits → verrou → nouvelle couche `admin` → persistance → recalcul
```

Exemple de bout en bout : l'administrateur publie `spaces@1.0.0` (flat) et `sites@1.0.0` (tree, parent `spaces`),
crée « Europe », puis « Paris » sous « Europe ». L'administrateur place l'app RH dans « Paris » (affectation). Contexte
{ Europe, Paris } : l'app est montée. L'utilisateur choisit « Berlin » : elle est démontée, sans code dans l'app.
Une app non placée reste dans la dimension par défaut.
