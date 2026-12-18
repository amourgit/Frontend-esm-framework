---
'@egen-civitas/esm-agent-interaction': minor
---

Agent F3.4 : observateur. `createObserver` attend la stabilité de l’écran (changements de l’arbre y compris dans les arbres d’ombre, `aria-busy`, `data-agent-busy`, animations finies, sondes de l’application) avec une borne, et détecte la reprise en main de l’utilisateur (événements de confiance) pendant une action, qu’il coupe par un `AbortSignal` ; voile de verrouillage en option. L’affichage du moteur (`data-agent-overlay`) est ignoré de la perception, des cibles et du recouvrement.
