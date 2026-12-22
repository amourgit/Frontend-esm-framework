---
'@egen-civitas/esm-embed-host': patch
---

fix(embed-host): la sonde silentSso recharge l'app jusqu'à la fin réelle de la chaîne OIDC

La page relais (HTML auto-submit ou POST→redirect) déclenche un `load` avant que la
session soit posée, et certaines apps la fixent en JS après le document final.
Chaque `load` de la sonde recharge désormais l'app, puis deux reloads de rattrapage
espacés une fois la chaîne silencieuse.
