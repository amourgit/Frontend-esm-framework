/**
 * Comparaison de textes pour les cibles : insensible à la casse, aux accents et aux espaces
 * multiples, et attentive à la **langue** de l'interface (en turc, `I` et `İ` ne se minusculisent
 * pas comme en français).
 */

function validLocale(locale: string | undefined): string | undefined {
  if (!locale) return undefined;
  try {
    return Intl.getCanonicalLocales(locale)[0];
  } catch {
    return undefined;
  }
}

export type Normalizer = (text: string) => string;

export function createNormalizer(locale?: string): Normalizer {
  const tag = validLocale(locale);
  return (text) => text.toLocaleLowerCase(tag).normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();
}
