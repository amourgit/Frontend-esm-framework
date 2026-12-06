---
'@egen-civitas/esm-app-shell': patch
---

Correctif cible native : les polices du thème ne sont plus chargées depuis Google Fonts.

La CSP native impose `font-src 'self'` et l'artefact doit rester autonome : `setupTheme()` est appelé avec `runtime.fonts: false` hors Web, et le script de démarrage ne rejoue plus depuis le cache que les feuilles de même origine (chemin ou URL absolue de l'application). Un `resolveHref` auto-hébergé reste possible via `runtime.fonts`.
