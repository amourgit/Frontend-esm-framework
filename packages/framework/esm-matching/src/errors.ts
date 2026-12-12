/** Erreur de configuration : levée à l'enregistrement, jamais pendant un run. */
export class MatchingConfigError extends Error {
  constructor(
    message: string,
    readonly path: string,
  ) {
    super(`[matching] ${path} : ${message}`);
    this.name = 'MatchingConfigError';
  }
}
