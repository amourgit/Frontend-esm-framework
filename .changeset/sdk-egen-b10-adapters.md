---
'@egen-civitas/sdk': minor
---

Adaptateurs (B10) : `@egen-civitas/sdk/react` (`EgenProvider`, `useEgen` → `EgenApp`, hooks locale/tenant/extensions/notify/event, et ajouts `useEgenNavigation`, `useEgenState`, `useEgenBeforeLeave`, `useEgenFormat`), `@egen-civitas/sdk/vue` (`createEgenPlugin` + composables, `close()` à `app.unmount()`), `@egen-civitas/sdk/browser` (bundle ESM autonome pour une import map, sans import nu). React et Vue sont des pairs optionnels. Les exemples de la doc d'usage (React, Vue, JavaScript natif) sont exécutés dans les tests.
