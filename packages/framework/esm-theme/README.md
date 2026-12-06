# @egen-civitas/esm-theme

Runtime de thème d'EGEN : il applique à l'écran le thème que le backend du Core lui donne, sans rien coder en dur.

- **Aucun thème codé en dur** : le seul thème embarqué est le repli de première visite hors ligne. Toute valeur (couleurs, polices, tailles, rayons, ombres, mouvement, composants…) vient du JSON de thème produit par TokiForge.
- **Vocabulaire ouvert** : peu importe le JSON reçu, tout ce qui est sûr devient une variable CSS, y compris les clés et groupes de tokens que le framework ne connaît pas. Les clés d'extension (hors `light`, `dark`, `tokens`) sont conservées et lisibles par `getTheme().getExtensions()`. Une valeur dangereuse est écartée seule, le reste du thème est appliqué.
- **Format** : `{ light, dark, tokens? }` — le squelette étendu de TokiForge (`schemaVersion 2`) : 44 clés de base + couleurs étendues dans `light`/`dark`, et `tokens` (typographie, tailles, rayons, bordures, ombres, layout, composants, mouvement, effets, z-index, icônes, accessibilité). Un thème v1 (44 clés) reste valide.
- **Variables CSS** sur `:root`, **mode sombre par la classe `.dark`** (shadcn / Tailwind v4). Convention : `light`/`dark` `<clé>` → `--<clé>` ; `tokens.<groupe>.<chemin>` → `--<groupe>-<chemin>` (kebab-case).
- **Le navigateur ne parle qu'au backend du Core, à la même origine** : `GET /api/theme`. Aucune URL absolue n'est acceptée ; l'identité vient de la session.

## Démarrage : cache local + revalidation

```
<head> : script du shell  →  pose <style id="egen-theme"> depuis le cache (1re peinture, avant tout JS)
setupTheme()  (synchrone)  →  applique le cache (sinon le repli embarqué), charge les polices
              (réseau)     →  GET /api/theme avec If-None-Match  →  200 : applique en direct + réécrit le cache
                                                                   304 : le cache est confirmé
              await        →  au plus 600 ms (cache présent) ou 3 s (première visite) ; les apps se montent ensuite
après         storage      →  un autre onglet qui met à jour le cache est répercuté ici, sans requête
              focus        →  revalidation conditionnelle au retour au premier plan (≥ 60 s d'intervalle)
```

Le backend est interrogé à **chaque** démarrage ; `localStorage` (`egen-theme-cache`, une entrée par `app`) évite l'attente et les requêtes inutiles (304). Si le backend répond après le budget, le thème est appliqué en direct, sans rechargement. Aucune panne ne bloque le démarrage : cache illisible ou refusé = purgé, repli appliqué.

## Typographie

- **Polices chargées** : la police principale de chaque pile `font-*` (y compris clés inconnues) et de `tokens.typography.fontFamily.*` est chargée (Google Fonts, une feuille par famille, graisses de `typography.fontWeight`/`scale`). Hébergement propre : `runtime: { fonts: { resolveHref: (famille) => '/fonts/…css' } }` ; désactivation : `fonts: false`.
- **Application** : la feuille globale du styleguide applique `--typography-font-family-body/heading/code/ui` et le crénage (`--tracking-normal`) à `html`, aux titres, au code et aux champs ; les styles `typography.scale.*` sont disponibles en classes `.typo-h1`, `.typo-lead`, `.typo-caption`… et les familles en Tailwind (`font-heading`, `font-body`, `font-display`, `font-ui`, `font-code`).

## Utilisation

```ts
import { setupTheme, getTheme, getThemeState, toggleThemeMode, resetThemeCache } from '@egen-civitas/esm-theme';

await setupTheme({ app: 'esm-app-shell' }); // une seule fois, au démarrage du shell
toggleThemeMode(); // clair/sombre, mémorisé (« egen-theme-mode »)
getTheme().getResolved()?.tokens; // thème résolu (valeurs par défaut et dérivées comprises)
getTheme().getExtensions(); // clés d'extension du thème
getThemeState(); // { origin: 'fallback' | 'cache' | 'network', checksum, etag, dropped }
resetThemeCache(); // à la déconnexion
```

Le module doit être partagé en **singleton** entre les micro-frontends (`@egen-civitas/esm-theme`, `singleton: true`).

## Contrat du backend

`GET /api/theme[?app=<id>]` → `200 { styles, checksum, sources }` avec `ETag` (`styles` = `{ light?, dark?, tokens?, …extensions }`), `304` si `If-None-Match` est à jour ; `POST /api/theme/applied` (audit, sans effet sur le rendu). `GET /v1/resolve` de TokiForge renvoie exactement cette forme (voir `egen-tokiforge`, `docs/SERVICE.md`).

## API

| Élément                                                                                             | Rôle                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setupTheme(options?)`                                                                              | Initialise le thème global, ne lève jamais. Options : `app`, `endpoint`, `defaultMode`, `modeStorageKey`, `timeoutMs` (3000), `revalidateBudgetMs` (600), `cache` (`false` = désactivé), `storage`, `revalidateOnFocus`, `revalidateMinIntervalMs`, `syncTabs`, `reportApplied`, `runtime`, `fetch` |
| `getTheme()`                                                                                        | `ThemeStylesRuntime` : `apply`, `setMode`, `setOverride` (valeurs **et tokens**, globales ou par zone), `getStyles`, `getResolved`, `getExtensions`, `getBaseCss`, `subscribe`                                                                                                                      |
| `getThemeState()`, `getThemeMode()`, `setThemeMode()`, `toggleThemeMode()`                          | État, mode                                                                                                                                                                                                                                                                                          |
| `reloadTheme()`, `resetThemeCache()`                                                                | Revalidation (`true` si un nouveau thème a été appliqué) ; oubli du cache                                                                                                                                                                                                                           |
| `sanitizeThemeStyles(doc)`                                                                          | Assainissement tolérant : `{ styles, dropped }`                                                                                                                                                                                                                                                     |
| `loadThemeFonts`, `extractFontFamilies`                                                             | Polices du thème                                                                                                                                                                                                                                                                                    |
| `readThemeCache`, `writeThemeCache`, `clearThemeCache`                                              | Cache de démarrage                                                                                                                                                                                                                                                                                  |
| `resolveTheme`, `getTokenDefinitions`, `buildEgenTokensDocument`, `configureThemePolicy`…           | Squelette étendu (TokiForge)                                                                                                                                                                                                                                                                        |
| `fetchTheme`, `reportThemeApplied`, `validateThemeStyles`, `themeStylesToCss`, `themeStylesToDtcg`… | Client, validation, sorties                                                                                                                                                                                                                                                                         |

## Licences

Code de tiers (TokiForge, MIT ; Tweakcn, Apache-2.0) : voir `NOTICE`, `LICENSE-MIT-TOKIFORGE`, `LICENSE-APACHE-2.0`.
