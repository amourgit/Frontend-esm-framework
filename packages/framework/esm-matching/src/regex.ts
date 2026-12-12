import type { MatchingLimits } from './types.js';

export interface RegexParams {
  pattern: string;
  flags?: string;
}

/**
 * Heuristique contre le retour arrière catastrophique : refuse les références arrière et un groupe répété sans borne qui
 * contient lui-même une répétition ou une alternative (`(a+)+`, `(a|aa)*`). Ce n'est pas une preuve d'innocuité.
 */
export function isRiskyPattern(pattern: string): boolean {
  if (/\\[1-9]|\\k</.test(pattern)) return true;
  const stack: boolean[] = [];
  let inClass = false;
  let closedRisky = false;
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === '\\') {
      i++;
      closedRisky = false;
      continue;
    }
    if (inClass) {
      inClass = char !== ']';
      continue;
    }
    const unbounded = char === '*' || char === '+' || (char === '{' && /^\{\d+,\}/.test(pattern.slice(i)));
    if (unbounded && closedRisky) return true;
    closedRisky = false;
    if (char === '[') inClass = true;
    else if (char === '(') stack.push(false);
    else if (char === ')') {
      closedRisky = stack.pop() ?? false;
      if (closedRisky && stack.length) stack[stack.length - 1] = true;
    } else if ((unbounded || char === '|' || /^\{\d+,\d+\}/.test(pattern.slice(i))) && stack.length) {
      stack[stack.length - 1] = true;
    }
  }
  return false;
}

export function compileRegex(params: unknown, limits: MatchingLimits): RegExp {
  const source =
    params instanceof RegExp
      ? { pattern: params.source, flags: params.flags }
      : typeof params === 'string'
        ? { pattern: params }
        : (params as RegexParams | undefined);
  if (!source || typeof source.pattern !== 'string' || !source.pattern) throw new Error('motif manquant');
  if (source.pattern.length > limits.maxRegexPatternLength) throw new Error('motif trop long');
  // `g` et `y` sont retirés : ils rendent `test` dépendant des appels précédents.
  const flags = (source.flags ?? '').replace(/[gy]/g, '');
  if (!/^[dimsuv]*$/.test(flags)) throw new Error(`drapeaux invalides « ${flags} »`);
  if (!limits.allowUnsafeRegex && isRiskyPattern(source.pattern)) {
    throw new Error('motif refusé : risque de blocage (répétitions imbriquées ou référence arrière)');
  }
  return new RegExp(source.pattern, flags);
}
