import { describe, expect, it } from 'vitest';
import { sanitizeThemeStyles } from './sanitize.js';
import { ThemeStylesRuntime } from './theme-styles-runtime.js';
import { defaultThemeStyles } from './theme-styles.js';

describe('sanitizeThemeStyles', () => {
  it('conserve tout ce qui est sûr, y compris les clés et groupes inconnus', () => {
    const { styles, dropped } = sanitizeThemeStyles({
      light: { ...defaultThemeStyles.light, 'brand-glow': 'oklch(0.7 0.2 300)' },
      dark: { ...defaultThemeStyles.dark },
      tokens: { typography: { fontFamily: { heading: "'Lora', serif" } }, studio: { grid: { gap: '12px' } } },
      futureKey: { a: 1 },
    });
    expect(styles.light['brand-glow']).toBe('oklch(0.7 0.2 300)');
    expect((styles.tokens as any).studio.grid.gap).toBe('12px');
    expect((styles as any).futureKey).toEqual({ a: 1 });
    expect(dropped).toEqual([]);
  });
  it('écarte seulement la valeur dangereuse : le reste du thème est appliqué', () => {
    const { styles, dropped } = sanitizeThemeStyles({
      light: { ...defaultThemeStyles.light, primary: 'red; } body{display:none' },
      dark: defaultThemeStyles.dark,
      tokens: { motion: { duration: { fast: '100ms', slow: 'url(http://x)' } } },
    });
    expect(styles.light.primary).toBeUndefined();
    expect((styles.tokens as any).motion.duration).toEqual({ fast: '100ms' });
    expect(dropped.join('\n')).toMatch(/light\.primary/);
    expect(dropped.join('\n')).toMatch(/tokens\.motion\.duration\.slow/);
    expect(() => new ThemeStylesRuntime({ fonts: false }).apply(styles)).not.toThrow();
  });
  it('ramène camelCase / snake_case au kebab-case, accepte les nombres, enveloppe { styles }', () => {
    const { styles, dropped } = sanitizeThemeStyles({
      styles: { light: { fontDisplay: 'Lobster', shadow_blur: 4 }, dark: {} },
    });
    expect(styles.light['font-display']).toBe('Lobster');
    expect(styles.light['shadow-blur']).toBe('4');
    expect(dropped.length).toBe(2);
  });
  it('un document sans light/dark est complété ; un non-objet donne un thème vide signalé', () => {
    expect(sanitizeThemeStyles({ tokens: { motion: { duration: { fast: '90ms' } } } }).styles.light).toEqual({});
    expect(sanitizeThemeStyles('x').dropped.length).toBe(1);
  });
  it('un thème assaini est toujours accepté par le runtime strict, tokens inclus', () => {
    const rt = new ThemeStylesRuntime({ fonts: false });
    const { styles } = sanitizeThemeStyles({
      light: defaultThemeStyles.light,
      dark: defaultThemeStyles.dark,
      tokens: { studio: { x: { y: '3px' } } },
    });
    rt.apply(styles);
    expect(document.getElementById('egen-theme')?.textContent).toContain('--studio-x-y: 3px;');
  });
});
