<!-- Copie VERBATIM de l'annexe E du document d'architecture (dépôt Core). Source normative des codes d'erreur : ne modifier qu'après la documentation. -->

## Annexe E — Codes d'erreur consolidés

| Code                          | Origine                         | Sens                                              | Nouvel essai ?                         |
| ----------------------------- | ------------------------------- | ------------------------------------------------- | -------------------------------------- |
| `RUN_STATE_INVALID`           | Gateway                         | Le run n'accepte pas d'action dans cet état.      | Non                                    |
| `CAPABILITY_UNKNOWN`          | Gateway                         | Capacité absente du catalogue.                    | Non                                    |
| `PERMISSION_DENIED`           | Gateway, connecteur             | Droit insuffisant.                                | Non (jamais de contournement)          |
| `MODE_VIOLATION`              | Gateway                         | Plan non conforme au mode de l'action.            | Non                                    |
| `NOT_POSSIBLE_VISUALLY`       | Agent                           | Action visuelle impossible en mode visuel strict. | Après décision de l'utilisateur        |
| `APPROVAL_DENIED`             | Gateway                         | L'utilisateur a refusé.                           | Non                                    |
| `APPROVAL_EXPIRED`            | Gateway                         | Accord non donné à temps.                         | Après nouvel accord                    |
| `BUDGET_EXCEEDED`             | Gateway                         | Budget du run dépassé.                            | Après décision de l'utilisateur        |
| `RATE_LIMITED`                | Gateway, Interaction Runtime    | Débit excessif.                                   | Oui, plus lentement                    |
| `DUPLICATE_ACTION`            | Gateway                         | Écriture déjà appliquée.                          | Non                                    |
| `JOURNAL_UNAVAILABLE`         | Gateway                         | Annonce impossible.                               | Oui                                    |
| `SESSION_REQUIRED`            | Gateway                         | Aucun navigateur connecté.                        | Après connexion                        |
| `SESSION_LOST` / `FRAME_GONE` | Canal, hôte                     | Navigateur ou iframe disparus.                    | Après reconnexion                      |
| `TARGET_NOT_FOUND`            | Interaction Runtime             | Cible introuvable après stabilisation.            | Selon le mode (bascule ou information) |
| `AMBIGUOUS_TARGET`            | Interaction Runtime             | Plusieurs cibles.                                 | Oui, après précision                   |
| `NOT_INTERACTABLE`            | Interaction Runtime             | Cible présente mais non actionnable.              | Selon la cause                         |
| `STALE_REF`                   | Interaction Runtime             | Écran changé.                                     | Oui, après relecture                   |
| `TIMEOUT`                     | Interaction Runtime, connecteur | Délai dépassé.                                    | **Observer d'abord**                   |
| `NAVIGATION_BLOCKED`          | Interaction Runtime             | Navigation interdite.                             | Non                                    |
| `SENSITIVE_FIELD`             | Interaction Runtime             | Champ secret.                                     | Non (l'utilisateur saisit)             |
| `FORBIDDEN_ZONE`              | Interaction Runtime             | Zone interdite à l'agent.                         | Non                                    |
| `FILE_NOT_ALLOWED`            | Interaction Runtime             | Fichier hors stockage de la plateforme.           | Non                                    |
| `IFRAME_NOT_COOPERATIVE`      | Hôte                            | Iframe sans SDK.                                  | Non                                    |
| `IFRAME_NOT_READY`            | Hôte                            | Iframe pas prête.                                 | Oui                                    |
| `USER_INTERRUPTED`            | Interaction Runtime             | L'utilisateur a repris la main.                   | Après reprise                          |
| `UNSIGNED_CALL`               | Canal                           | Ordre non signé ou invalide.                      | Non (alerte)                           |
| `UI_CHANGED`                  | Rejeu                           | L'interface ne correspond plus au script.         | Réparation encadrée                    |
| `VERIFICATION_FAILED`         | Agent                           | Résultat attendu non observé.                     | Avec précaution (§12.6)                |
| `CONNECTOR_NOT_FOUND`         | Runtime Providers               | Aucun connecteur.                                 | Non                                    |
| `PROVIDER_UNAVAILABLE`        | Runtime Providers               | Service injoignable.                              | Oui                                    |
| `PROVIDER_TIMEOUT`            | Runtime Providers               | Délai dépassé.                                    | **Observer d'abord**                   |
| `PROVIDER_FAILED`             | Runtime Providers               | Échec métier.                                     | Selon le message                       |
| `INPUT_INVALID`               | Runtime Providers, Gateway      | Paramètres invalides.                             | Oui, après correction                  |
