---
'@egen-civitas/esm-embed-host': patch
---

fix(embed-host): la sonde silentSso recharge l'app une fois la chaîne OIDC terminée

La chaîne peut traverser plusieurs documents (page relais → Keycloak → callback)
et certaines apps posent la session en JS après le document final. Chaque `load`
repoussait un reload et faisait clignoter l'iframe en pleine navigation : on attend
désormais 1 s de silence puis on recharge trois fois, ce qui couvre aussi les sessions
posées en JS après le document final.
