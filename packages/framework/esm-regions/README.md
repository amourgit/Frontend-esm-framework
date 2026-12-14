# @egen-civitas/esm-regions

Moteur de régions : un seul contenant, imbriquable sans limite, décrit en JSON.

```ts
// Shell, une fois, avant le rendu
const system = configureRegionSystem({ policy, persistence, defaultRegion: 'topbar.tools' });
system.propose('@egen/esm-navigation-app', document); // { regions, elements }
await system.setContext({ organization, dimension, roles, user });
```

```tsx
<RegionsProvider>
  <header>
    <RegionGroup prefix="topbar." />
  </header>
</RegionsProvider>
```

Une app déclare un élément dans son `routes.json` :
`{ "slot": "region-slot", "component": "…", "meta": { "region": { "parent": "topbar.tools", "order": 10 } } }`

## Registre et glisser-déposer

Un élément sans région (et sans `defaultRegion`) est **masqué** : il attend dans le registre (`tree.orphans`).
Pendant l'édition, on le glisse dans une région. L'interface de l'application marque ses sources et ses cibles :
`data-region-drag="element:<id>"`, `data-region-drop="new"` (avec `data-region-parent` facultatif) ou
`data-region-drop="registry"`.

## Couches

Proposition des apps, puis organisation, dimension, rôle, utilisateur (`layerOrder` pour changer l'ordre).
Chaque couche n'enregistre que ses différences.

## Édition

`system.edit(portée)` ouvre un brouillon (c'est ce que branche l'interrupteur des Paramètres), `execute(commande)`,
`undo`, `redo`, `changes()` (résumé à confirmer), `publish()`, `resolveConflict()`, `history()`, `restore()`.
Pendant un brouillon : clic et flèches pour sélectionner, `Ctrl + Alt gauche` + glisser pour trier.
Le panneau de réglages est fourni par l'application (`useRegions`, `REGION_FIELDS`) et porte `data-region-editor-ui`.

## Droits et sécurité

Refus par défaut ; `adminRoles` ne peut pas être verrouillé dehors. **Masquer n'est pas sécuriser** : ces contrôles
guident l'interface, le serveur doit vérifier les rôles à la publication et à l'accès aux données.
`browserPersistence` est provisoire : un serveur se branche en implémentant `PersistencePort`.
