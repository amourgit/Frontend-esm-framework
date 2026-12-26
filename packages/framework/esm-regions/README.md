# @egen-civitas/esm-regions

Moteur de régions : un seul contenant, imbriquable sans limite, décrit en JSON.

```ts
// Shell, une fois, avant le rendu
const system = configureRegionSystem({ persistence, defaultRegion: 'page.principal' });
system.propose('@egen/esm-navigation-app', document); // { regions, elements }
await system.setContext({ organization, dimension, user });
```

```tsx
<RegionsProvider>
  <Region id="page" /> {/* la région `page` EST la page : tout le reste est dans l'arbre */}
</RegionsProvider>
```

`RegionGroup prefix="…"` reste disponible pour afficher les régions sans parent d'un préfixe dans un conteneur classique.

Une app déclare un élément dans son `routes.json` :
`{ "slot": "region-slot", "component": "…", "meta": { "region": { "parent": "page.haut", "order": 10 } } }`

## Les apps contribuent des sous-arborescences

Plus de slot fixe à connaître : une app propose une **composition** dans son `routes.json`, et elle enrichit
l'arbre global de régions, à toute profondeur.

```json
{
  "regions": {
    "regions": {
      "notes.carte": { "parent": "page.principal", "rules": { "block": true } },
      "notes.carte.corps": { "parent": "notes.carte", "order": 10 },
      "notes.carte.actions": { "parent": "notes.carte", "order": 20, "rules": { "block": true } }
    },
    "elements": { "notes-liste": { "parent": "notes.carte.corps" }, "notes-enregistrer": { "parent": "notes.carte.actions" } }
  },
  "extensions": [
    { "name": "notes-liste", "component": "liste", "meta": { "region": {} } },
    { "name": "notes-enregistrer", "component": "enregistrer", "meta": { "region": {} } }
  ]
}
```

- `regions` (clé de `routes.json`) : le document de régions de l'app (`screens`, `regions`, `elements`). Il peut
  contribuer un élément, un conteneur, une région, des régions imbriquées ou une interface complète.
- Une extension **sans `slot`** qui déclare `meta.region` ou `meta.regions` est posée d'office dans l'arbre
  (`COMPOSITION_SLOT`). Un `slot` nommé reste honoré.
- `registerComposition(source, document, rank)` : le rang (défaut 0) départage les réglages contradictoires, le plus haut
  l'emporte. Une disposition par défaut se pose à un rang négatif : toute app, tout déploiement et tout utilisateur
  peut la surcharger, quel que soit l'ordre alphabétique des noms.
- Une app peut aussi contribuer dans les régions d'une autre app : les propositions se composent, l'ordre d'arrivée
  n'y change rien, et les couches organisation, dimension et utilisateur ont toujours le dernier mot.

## Les pages dans les régions, leur vie, leur état

- **Placement** : une page de `routes.json` peut déclarer `"region": "page.principal"` (ou un objet de réglages)
  au lieu de `containerDomId`. Son nœud racine est créé une fois, hors de l'arbre React, puis **adopté** par la
  région **tant que la page est montée** ; démontée, il retourne en réserve et ne laisse rien dans la région.
- **Une seule page de contenu** : `page.principal` monte une page à la fois. Si plusieurs répondent à l'adresse :
  la route la plus précise (une chaîne l'emporte sur `routeRegex`), puis le nom. `"fallback": true` (404) ne monte
  que si aucune autre ne répond.
- **Pages de service** : une page sans contenu (surveillance, pastille, redirection, surcouche) déclare
  `"region": false` : montée selon sa route, hors de l'arbre de régions, sans compter dans l'exclusivité.
- **Vie à la navigation** (`lifecycle`) : `route` (défaut, démontée quand on quitte la route). `kept` (reste
  montée et masquée, au plus `maxKept`) et `permanent` ne valent que **hors** de `page.principal`, où ils sont
  ignorés. Une page masquée est rendue inerte et reçoit `egen:page-suspend`, puis `egen:page-resume`.
- **Règles de route** : `visibility.rule` accepte `{ "route": "/notes*" }` et `{ "notRoute": ["/login*"] }`
  (motifs avec `*`, jamais d'expression régulière). Elles suivent la navigation.
- **Rechargement** : une instance vivante ne survit pas à un rechargement, son **état** oui. `useSnapshotState(clé,
  initial)` (esm-react-utils) ou `saveSnapshot` / `loadSnapshot` (esm-state) le sauvent et le restaurent. Lié à
  l'utilisateur connecté, versionné, plafonné à 256 Ko, effacé à la déconnexion et au changement d'utilisateur.

## Registre et glisser-déposer

Un élément sans région (et sans `defaultRegion`) est **masqué** : il attend dans le registre (`tree.orphans`).

Pendant l'édition, tout se glisse à la souris ou au doigt : éléments, régions, et « nouvelle région ».

- Au **milieu** d'une région : on range dedans, entre les voisins (un trait montre la place).
- Près d'un **bord** (8 px au plus) : on range à côté de cette région.
- Pendant l'édition, chaque région a une petite marge intérieure : une cascade reste visible et cliquable.
- Dans une région `free` ou `absolute` : on pose aux coordonnées du pointeur (`position.x`, `position.y`).
- `Échap` annule le glissement en cours.

Il n'y a **pas de « sous-région »** : une région dans une région est une région, sans limite de profondeur.

L'interface de l'application marque ses sources et ses cibles : `data-region-drag="new"` (région à créer),
`data-region-drag="element:<id>"`, `data-region-drop="new"` (déposer un élément dans une région créée pour lui,
`data-region-parent` facultatif) ou `data-region-drop="registry"`.

## Animations (communes à toutes les régions)

Rien à écrire dans les apps : tout fournisseur `RegionsProvider` anime ses régions pendant l'édition (et les régions
éphémères hors édition).

- Un nœud **déplacé** glisse de son ancienne place à la nouvelle ; un nœud **créé** apparaît ; un nœud **retiré**
  s'efface ; le contenant qui **reçoit** s'illumine un court instant.
- Pendant un **glissement**, un fantôme suit le pointeur, un trait (entre deux voisins) ou un cadre (dedans, pose
  libre) marque la destination exacte et une étiquette la nomme (« Dans … », « Avant … », « Après … ») ou la refuse
  (« Impossible ici »). Au dépôt, le nœud repart de là où on l'a lâché ; sans dépôt valable, le fantôme revient.
- Les réglages (couleurs, marges, espacement…) se voient **en direct** : ils passent par des transitions, dès la
  modification du brouillon, sans enregistrement.
- `prefers-reduced-motion: reduce` supprime tout mouvement ; les résultats restent identiques.

## Tout se range comme dans un dossier

```tsx
<Region id="body" settings={{ size: { height: '100vh' } }}>
  <Region id="haut">
    <TopBar id="topbar" />
  </Region>
  <Region id="centre" settings={{ size: { grow: 1 } }}>
    <main id="main">…</main>
  </Region>
</Region>
```

Une `<Region>` est un dossier ; toute balise ou tout composant écrit dedans est un fichier (identifiant : son `id`).
Chacun se configure et se déplace dans l'interface, sans être remonté. `<Region id="x" />` seule affiche la région.
Pendant l'édition, les commandes d'un contenu restent utilisables. `?regions=safe` ignore les réglages de l'interface.

## Régions en bloc (poupées russes)

Une région se configure comme un bloc par ses `rules`. Chaque région applique **sa** règle à ce qu'elle contient,
jamais celle d'une autre : une sous-région peut être un bloc à son tour.

| Réglage | Effet |
| --- | --- |
| `rules.block: true` | Rien de ce qu'elle contient (à toute profondeur) ne peut en sortir ; le contenu se réorganise librement dedans. Le bloc se déplace entier. |
| `rules.lock: true` | Structure gelée : plus de déplacement, création ni retrait à l'intérieur. Les réglages de chaque nœud restent modifiables. |
| `rules.accepts: [...]` | Ce qui peut y entrer (`[]` : rien ; elle est alors fermée). |
| `rules.keep: true` | La région elle-même ne change pas de parent. |

Exemple : une carte `rules: { block: true }` garde son bouton « Enregistrer » dans sa zone d'actions ; la zone
d'actions peut être un bloc elle aussi. Refus : `BLOCKED`, `LOCKED`, `KEPT`, `REFUSED` (commandes et glisser-déposer).

`block` et `lock` déclarés par une **app** (proposition) sont fermes : aucune couche (organisation, dimension,
utilisateur) ne peut les désactiver (`PROTECTED`).

Supprimer une région (par une couche) ou la laisser expirer ne supprime pas son contenu : il remonte chez son plus proche
ancêtre encore présent, de grand-parent en grand-parent. Un parent jamais déclaré laisse la région sans parent.

Déplacer une région déplace tout son contenu. La **masquer** (`visibility.hidden`) garde tout monté (état,
enfants) : le contenu est seulement non affiché (estompé en édition pour rester atteignable). Une dimension ou
une règle qui ne correspond pas retire en revanche le nœud.

## Couches

Proposition des apps, puis organisation, dimension, utilisateur (`layerOrder` pour changer l'ordre). Chaque couche
n'enregistre que ses différences. **La couche la plus haute gagne toujours** : ce qui est configuré dans l'UI prime.

## Écrans

Tout réglage, placement compris, se surcharge par écran. Un écran est un intervalle ou une valeur unique, nommé dans
`screens` (par une app ou dans l'UI) ou écrit directement (`"390"`, `"0-639"`, `"1024-"`).

```json
{
  "screens": { "phone": { "maxWidth": 639 }, "kiosk": { "width": 1080, "height": 1920 } },
  "regions": {
    "page.haut": {
      "layout": { "direction": "row" },
      "responsive": { "phone": { "layout": { "direction": "column" }, "order": 5 } }
    }
  }
}
```

Une app déclare la même chose dans `routes.json` : `meta.region` pour son élément, `meta.regions` pour un document.
Dans une couche, le général s'applique puis les écrans correspondants, du plus large au plus précis (`priority` pour
forcer). `appearance.css` accepte toute autre propriété CSS.

## Mode édition

Un seul interrupteur pour toute l'application : `setEditMode(true)` (Paramètres). Tout système configurable lit
`useEditMode()` / `isEditMode()`. Au survol : cadre et nom ; au clic : la région reste encadrée (cadre renforcé) et le panneau
(`registerRegionPanel`) s'ouvre à côté. Fermer le panneau ne quitte pas l'édition. Le clic droit n'est pas utilisé.

## Édition

`system.edit(portée)` ouvre un brouillon (c'est ce que branche l'interrupteur des Paramètres), `execute(commande)`,
`undo`, `redo`, `changes()` (résumé à confirmer), `publish()`, `resolveConflict()`, `history()`, `restore()`.
Pendant un brouillon : clic et flèches pour sélectionner, `Ctrl + Alt gauche` + glisser pour trier.
Le panneau de réglages est fourni par l'application (`useRegions`, `REGION_FIELDS`) et porte `data-region-editor-ui`.

## Droits et sécurité

Le moteur ne connaît **aucun rôle** : qui peut configurer quoi relève d'un service métier. **Masquer n'est pas
sécuriser** : le serveur vérifie l'accès aux données et à la publication (en implémentant `PersistencePort`).
`browserPersistence` est provisoire.

## Ossature par défaut de la page

Proposée par l'app `esm-layout-app` au rang `-10` (toute app ou couche passe par-dessus). Chaque région du squelette est `keep` :
elle ne change pas de parent et ne se supprime pas (ni une région qui en contient une).

```
page                        colonne, couvre le viewport
├── page.fond        (5)    fond fixe derrière (niveaux page.fond.app, page.fond.page)
├── page.haut        (10)   barre du haut (topbar.*)
├── page.corps       (20)   ligne, occupe l'espace restant
│   ├── page.rail-gauche (10)
│   ├── page.zone        (20)  colonne
│   │   ├── page.zone.ligne (10)  ligne : page.zone-gauche (10), page.principal (20, les pages), page.zone-droite (30)
│   │   └── page.zone-bas   (20)
│   ├── page.rail-droite (30)
│   └── page.espace-travail (40)
└── page.bas         (30)   colonne, ne se comprime pas
    └── page.pied    (10)   footer
```
