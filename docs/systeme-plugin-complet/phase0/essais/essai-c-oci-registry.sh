#!/usr/bin/env bash
# Essai jetable (c) — Phase 0 : un bundle OCI (type EGEN) est poussé dans un registre puis relu avec ORAS.
# Cible par défaut : zot local (Docker). Pour Harbor : REGISTRY=harbor.exemple.org:443 PROJECT=egen-essai LOGIN=1 ./essai-c-oci-registry.sh
# Prérequis : docker, oras >= 1.2, jq, sha256sum.   Aucun secret n'est écrit sur disque ; identifiants via ORAS_USER / ORAS_PASS.
set -euo pipefail

REGISTRY="${REGISTRY:-localhost:5000}"
PROJECT="${PROJECT:-egen-essai}"
TAG="${TAG:-0.0.1}"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"; [ -n "${ZOT_STARTED:-}" ] && docker rm -f egen-zot >/dev/null 2>&1 || true' EXIT
ART_TYPE="application/vnd.egen.plugin.v1+json"
need() { command -v "$1" >/dev/null || { echo "Prérequis manquant : $1" >&2; exit 2; }; }
need oras; need jq; need sha256sum

if [ "$REGISTRY" = "localhost:5000" ]; then
  need docker
  docker run -d --rm --name egen-zot -p 5000:5000 ghcr.io/project-zot/zot-linux-amd64:latest >/dev/null; ZOT_STARTED=1
  for _ in $(seq 1 30); do curl -fs "http://localhost:5000/v2/" >/dev/null && break; sleep 1; done
  PLAIN="--plain-http"
else
  PLAIN=""
  [ -n "${LOGIN:-}" ] && oras login "$REGISTRY" -u "${ORAS_USER:?ORAS_USER requis}" -p "${ORAS_PASS:?ORAS_PASS requis}"
fi

cd "$WORK"
mkdir -p frontend && echo 'console.log("remote")' > frontend/main.js
cat > egen-plugin.yaml <<'YAML'
schemaVersion: 1
id: essai.demo
name: Démo
version: 0.0.1
description: Bundle d'essai (phase 0).
license: Apache-2.0
publisher: { id: essai, name: Essai, url: https://essai.example }
kind: frontend
compat: { core: ">=0.0.0", framework: "^6.0.0" }
components:
  - { id: web, type: frontend-native, module: "@essai/esm-demo-app", routes: ./routes.json }
YAML
echo '{"version":"0.0.1","pages":[],"extensions":[]}' > routes.json
tar -czf frontend.tgz -C frontend .

REF="$REGISTRY/$PROJECT/essai.demo:$TAG"
echo "# Push"; oras push $PLAIN --artifact-type "$ART_TYPE" "$REF" \
  egen-plugin.yaml:application/vnd.egen.plugin.manifest.v1+yaml \
  frontend.tgz:application/vnd.egen.plugin.frontend.v1.tar+gzip | tee push.log
DIGEST="$(grep -oE 'sha256:[0-9a-f]{64}' push.log | tail -1)"; echo "Digest : $DIGEST"

echo "# Lecture du manifeste OCI"; oras manifest fetch $PLAIN "$REGISTRY/$PROJECT/essai.demo@$DIGEST" | jq -e --arg t "$ART_TYPE" '.artifactType == $t' >/dev/null && echo "artifactType OK"
echo "# Pull par digest"; mkdir -p out && oras pull $PLAIN -o out "$REGISTRY/$PROJECT/essai.demo@$DIGEST" >/dev/null
diff -q egen-plugin.yaml out/egen-plugin.yaml && diff -q frontend.tgz out/frontend.tgz && echo "Contenu identique"
echo "# Referrers (OCI 1.1)"; oras discover $PLAIN "$REGISTRY/$PROJECT/essai.demo@$DIGEST" || echo "(referrers non supportés par ce registre : à consigner)"
echo "ESSAI (c) : CONCLUANT"
