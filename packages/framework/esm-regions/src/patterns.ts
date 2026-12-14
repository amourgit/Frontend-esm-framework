/** Motif d'identifiant : exact, ou préfixe terminé par `*`. */
export const matchesPattern = (pattern: string, id: string) =>
  pattern.endsWith('*') ? id.startsWith(pattern.slice(0, -1)) : pattern === id;
