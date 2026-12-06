# Essais jetables de la phase 0

Quatre essais valident les hypothèses qui figent le périmètre de FW-02 et des phases 4 et 5 (Annexe A §13, point 5). Ils sont **jetables** : leurs résultats se consignent dans le rapport de phase 0, pas les scripts de production.

| Essai | Fichier | Exécuté par l'agent | Prérequis chez vous |
| --- | --- | --- | --- |
| (a) retrait à chaud `unregisterApplication` | `essai-a-unregister.mjs` | **Oui** (jsdom) : concluant | Node 22, `yarn install` du framework |
| (b) confinement d'un échec de chargement | `essai-b-load-failure.mjs` | Non (pas de navigateur) | Node ≥ 20, `npm i -D playwright && npx playwright install chromium`, Core servi localement |
| (c) bundle OCI : push puis relecture ORAS | `essai-c-oci-registry.sh` | Non (pas de Docker ni ORAS) | Docker, `oras` ≥ 1.2, `jq` ; pour Harbor : un projet et un compte robot |
| (d) cosign : signature, vérification, altération | `essai-d-cosign.sh` | Non (pas de cosign) | `cosign` ≥ 2.4, `oras`, `jq`, un registre (essai c) |

## Exécution

```bash
# (a) déjà concluant ; à rejouer :
node docs/systeme-plugin-complet/phase0/essais/essai-a-unregister.mjs

# (c) puis (d), registre zot local jetable
cd docs/systeme-plugin-complet/phase0/essais
./essai-c-oci-registry.sh
./essai-d-cosign.sh          # attend le registre : lancer d'abord (c) avec ZOT conservé, ou fournir REGISTRY=...

# (b) Core servi sur 8080 ; trois modes de sabotage
for m in 404 syntax hang; do CORE_URL=http://localhost:8080 TARGET=esm-ui-kit-app MODE=$m node essai-b-load-failure.mjs; done
```

Notes : (d) a besoin d'un registre actif ; `essai-c` arrête son zot en sortie, donc lancez zot à part (`docker run -d --rm --name egen-zot -p 5000:5000 ghcr.io/project-zot/zot-linux-amd64:latest`) avant (d). Pour Harbor, exportez `REGISTRY`, `PROJECT`, `LOGIN=1`, `ORAS_USER`, `ORAS_PASS`.

## Ce qu'il faut me renvoyer

Pour chaque essai : la sortie complète et le verdict final (`CONCLUANT` / `CONFINÉ` / `NON CONFINÉ`). Un `NON CONFINÉ` en (b) ajoute un confinement dans FW-17 ; un registre sans *referrers* en (c) est à consigner (impact sur les attestations).

## Sécurité

Aucun secret n'est stocké. La paire de clés de (d) est éphémère. Les identifiants de registre passent par variables d'environnement.
