# Structure proposée des trois nouveaux dépôts

Règles communes : licence Apache-2.0 ; branche `main` protégée (revue d'un second développeur, CI verte obligatoire) ; un ticket = une branche = une demande de fusion (< 600 lignes hors tests) ; commits citant l'identifiant du ticket ; `CHANGELOG` + `ADR` dans `docs/`.

## `egen-plugin-manager` (Go ≥ 1.23, ADR-15)

```
cmd/plugin-manager/        # binaire du service
internal/
  api/                     # HTTP plugin-manager/v1 (OpenAPI → handlers), problem+json, Idempotency-Key, If-Match
  store/                   # PostgreSQL (pgx), migrations (golang-migrate), modèle PM-02
  oci/                     # sources et bundles (oras-go)
  verify/                  # cosign (sigstore-go), SBOM, politiques OPA (ADR-16)
  policy/                  # politiques Rego + tests `opa test`
  resolver/                # SemVer, dépendances, contrats, cycles
  operations/              # machine à états, journal durable, reprise (PM-06)
  runtime/                 # interface RuntimeAdapter + adaptateurs (kubernetes/, external/)
  assets/                  # interface AssetStore (ADR-18), SRI SHA-384
  authz/                   # client OpenFGA, tuples, projection
  registry/                # Registre du Core (ETag, SSE)
api/openapi.yaml           # source de vérité du contrat (XIV.3.2)
deploy/                    # Dockerfile (distroless, non-root), chart Helm
docs/adr/  docs/exploitation/
```
Règle d'architecture testée en CI : aucun import de Kubernetes ou Flux hors de `internal/runtime/kubernetes`.

## `egen-plugin-tooling`

```
cmd/egen-plugin/           # CLI Go (new, dev, validate, generate, build, pack, publish, verify, conformance)
schemas/                   # JSON Schema 2020-12 du manifeste v1 (CL-01) + exemples valides/invalides
packages/backend-sdk-ts/   # bibliothèque TypeScript backend (CL-07)
conformance/               # suite de conformité backend (XIV.4.7)
templates/                 # gabarits natif, embarqué, backend
```
Note : depuis la réforme (ADR-22), la CLI `egen` (TypeScript) vit dans le **Core** (`packages/tooling/egen`), pas dans le framework. Le groupe `egen plugin …` doit s'y intégrer ; le rattachement exact est une décision ouverte (`PLAN-REVISE-POST-REFORME.md`, § 5, point 2). Proposition : `egen plugin` délègue au binaire Go, installé séparément, pour éviter de dupliquer la validation. **À trancher** (nouvelle ADR).

## `egen-plugin-infra`

```
harbor/  zot/  flux/  openfga/ (modèle XIV.5 + tests A1–A8)  nats/  envoy/  openbao/  kyverno/  observability/
profiles/small/  profiles/standard/    # Compose/Podman vs Kubernetes
scripts/                               # installation reproductible, vérification des prérequis
```

## CI commune (GitHub Actions)

| Étape | Outil |
| --- | --- |
| Lint Go | `golangci-lint` |
| Tests | `go test -race -cover` ; `opa test` ; tests de contrat générés depuis OpenAPI |
| Sécurité | `govulncheck`, `gitleaks` |
| Licences | `go-licenses` (refus BUSL, SSPL, AGPL non décidée) |
| Contrat | `spectral` (OpenAPI), validation des schémas JSON |
| Images | `docker build` + SBOM (Syft) + signature cosign en publication |
| Infra | `kubeconform`, `helm lint`, `conftest` |
