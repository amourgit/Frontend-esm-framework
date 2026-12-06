#!/usr/bin/env bash
# Vérifie les prérequis du poste pour les essais de phase 0 et les phases suivantes. Ne modifie rien.
declare -A MIN=( [node]="20" [git]="2" [docker]="24" [oras]="1.2" [cosign]="2.4" [jq]="1.6" [go]="1.23" [opa]="0.68" [kubectl]="1.29" [kind]="0.23" [helm]="3.14" [flux]="2.3" )
ok=0; ko=0
for t in node git docker oras cosign jq go opa kubectl kind helm flux; do
  if command -v "$t" >/dev/null 2>&1; then v="$("$t" --version 2>&1 | head -1 || "$t" version 2>&1 | head -1)"; printf '  OK   %-8s (min %s)  %s\n' "$t" "${MIN[$t]}" "$v"; ok=$((ok+1))
  else printf '  MANQUE %-8s (min %s)\n' "$t" "${MIN[$t]}"; ko=$((ko+1)); fi
done
echo; echo "Présents : $ok · Manquants : $ko  (essais phase 0 : node, docker, oras, cosign, jq ; Playwright : npx playwright install chromium)"
[ "$ko" -eq 0 ]
