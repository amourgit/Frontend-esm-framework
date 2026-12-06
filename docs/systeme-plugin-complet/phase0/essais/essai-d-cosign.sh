#!/usr/bin/env bash
# Essai jetable (d) — Phase 0 : signature et vérification cosign d'un bundle, y compris détection d'une altération.
# Prérequis : un registre accessible (voir essai-c), cosign >= 2.4, oras, jq.
# Clés : paire éphémère générée dans un répertoire temporaire détruit en sortie (ESSAI UNIQUEMENT ; la production utilise OpenBao transit, ADR-17).
set -euo pipefail
REGISTRY="${REGISTRY:-localhost:5000}"; PROJECT="${PROJECT:-egen-essai}"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
need() { command -v "$1" >/dev/null || { echo "Prérequis manquant : $1" >&2; exit 2; }; }
need cosign; need oras; need jq
PLAIN=""; [ "$REGISTRY" = "localhost:5000" ] && PLAIN="--plain-http" && export COSIGN_ALLOW_INSECURE_REGISTRY=true  # registre local en HTTP
export COSIGN_PASSWORD="${COSIGN_PASSWORD:-essai-phase0}"

cd "$WORK"; echo 'v1' > a.txt
oras push $PLAIN --artifact-type application/vnd.egen.plugin.v1+json "$REGISTRY/$PROJECT/essai.signe:1" a.txt:text/plain | tee push.log >/dev/null
DIGEST="$(grep -oE 'sha256:[0-9a-f]{64}' push.log | tail -1)"; REF="$REGISTRY/$PROJECT/essai.signe@$DIGEST"

cosign generate-key-pair >/dev/null 2>&1
# cosign >= 3 : pas de journal de transparence (Rekor) → config de signature vide.
cosign signing-config create --out signing-config.json
echo "# Signature (sur le DIGEST, jamais sur un tag)"; cosign sign --yes --key cosign.key --signing-config signing-config.json "$REF"
echo "# Vérification attendue : OK";    cosign verify --key cosign.pub --insecure-ignore-tlog=true "$REF" >/dev/null && echo "OK"
echo "# Mauvaise clé : doit ÉCHOUER";   cosign generate-key-pair --output-key-prefix autre >/dev/null 2>&1
if cosign verify --key autre.pub --insecure-ignore-tlog=true "$REF" >/dev/null 2>&1; then echo "ERREUR : vérifié avec la mauvaise clé"; exit 1; else echo "Refus correct"; fi
echo "# Altération : un autre contenu a un autre digest, donc aucune signature"
echo 'v2-altere' > a.txt
oras push $PLAIN --artifact-type application/vnd.egen.plugin.v1+json "$REGISTRY/$PROJECT/essai.signe:2" a.txt:text/plain | tee push2.log >/dev/null
D2="$(grep -oE 'sha256:[0-9a-f]{64}' push2.log | tail -1)"
if cosign verify --key cosign.pub --insecure-ignore-tlog=true "$REGISTRY/$PROJECT/essai.signe@$D2" >/dev/null 2>&1; then echo "ERREUR : contenu non signé accepté"; exit 1; else echo "Refus correct (SIGNATURE_MISSING attendu côté Plugin Manager)"; fi
echo "# Attestation SBOM (referrer)"; echo '{"bomFormat":"CycloneDX","specVersion":"1.5","components":[]}' > sbom.json
cosign attest --yes --key cosign.key --signing-config signing-config.json --type cyclonedx --predicate sbom.json "$REF" >/dev/null && echo "Attestation posée"
cosign verify-attestation --key cosign.pub --insecure-ignore-tlog=true --type cyclonedx "$REF" >/dev/null && echo "Attestation vérifiée"
echo "ESSAI (d) : CONCLUANT"
