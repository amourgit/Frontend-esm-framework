---
'@egen-civitas/esm-api': major
'@egen-civitas/esm-framework': major
'@egen-civitas/esm-react-utils': minor
'@egen-civitas/esm-globals': major
'@egen-civitas/esm-embed-protocol': minor
'@egen-civitas/esm-embed-client': minor
'@egen-civitas/esm-embed-host': minor
'@egen-civitas/esm-embed-testing': minor
'@egen-civitas/sdk': minor
'@egen-civitas/egen': minor
'@egen-civitas/rspack-config': minor
'@egen-civitas/esm-app-shell': major
---

Retrait définitif du système tenant (ADR-21) : une instance EGEN est une unité d'exécution autonome. Supprimés : le paquet `esm-tenant`, `getTenantId`/`tenantHeaders`/`isMultiTenant`/`subscribeTenant`, l'en-tête `X-Tenant-ID`, les globales `egenTenant*` et `egenCtxTenantScoped`, les variables `EGEN_TENANT_*` et `EGEN_CTX_TENANT_SCOPED` (et leur préfixe public), la capacité `tenant` du protocole embed (`useEgenTenant`, `client.tenant`, `HostProviders.tenant`, option `tenant` du simulateur).
