/**
 * Faux navigateur : un `window` et un DOM réels mais sans navigateur, pour tester le moteur
 * d'interaction (phases F3 et suivantes) sans lancer Chromium. Basé sur `happy-dom`, comme
 * `esm-embed-testing`.
 */
import { Window } from 'happy-dom';

export interface FakeBrowserOptions {
  /** Adresse initiale de la page. Par défaut `https://egen.test/`. */
  url?: string;
  /** Contenu initial du `<body>`. */
  html?: string;
  width?: number;
  height?: number;
}

export interface FakeBrowser {
  readonly window: Window;
  readonly document: Window['document'];
  /** Change l'adresse de la page (chemin ou adresse complète), sans chargement. */
  navigate(target: string): void;
  /** Libère les ressources (minuteries, écouteurs). À appeler en fin de test. */
  close(): Promise<void>;
}

export function createFakeBrowser(options: FakeBrowserOptions = {}): FakeBrowser {
  const window = new Window({
    url: options.url ?? 'https://egen.test/',
    width: options.width ?? 1280,
    height: options.height ?? 800,
  });
  if (options.html !== undefined) window.document.body.innerHTML = options.html;
  return {
    window,
    document: window.document,
    navigate(target) {
      window.happyDOM.setURL(new URL(target, window.location.href).href);
    },
    close: () => window.happyDOM.close(),
  };
}
