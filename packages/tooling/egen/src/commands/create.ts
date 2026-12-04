import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';

export const FRAMEWORKS = ['react', 'vue', 'vanilla'] as const;
export type Framework = (typeof FRAMEWORKS)[number];
export const INTEGRATIONS = ['embedded', 'native', 'webcomponent'] as const;
export type Integration = (typeof INTEGRATIONS)[number];

export interface CreateAppOptions {
  /** Nom du projet et du module (minuscules, chiffres, tirets). */
  name: string;
  framework?: Framework;
  /** Seule `embedded` (iframe) est disponible : les gabarits natifs et Web Component viendront avec leurs apps de référence. */
  integration?: Integration;
  /** Répertoire à créer (défaut : `./<name>`). Refusé s'il existe et n'est pas vide. */
  dir?: string;
  /** Titre affiché (défaut : le nom, lisible). */
  title?: string;
  /** Surcharges pour les tests. */
  templatesDir?: string;
  sdkVersion?: string;
  egenVersion?: string;
}

export interface CreateAppResult {
  dir: string;
  template: string;
  files: string[];
}

const NAME_RE = /^[a-z][a-z0-9-]{1,62}$/;
// `import.meta.dirname` : src/commands (tests) ou dist/commands (publié) — la racine du paquet est deux niveaux plus haut dans les deux cas.
const PKG_ROOT = resolve(import.meta.dirname, '..', '..');

const titleOf = (name: string): string => name.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(p);
    else yield p;
  }
}

/** Crée un projet à partir d'un gabarit versionné avec la CLI (épinglé sur la version du SDK avec laquelle il a été testé). */
export function createApp(o: CreateAppOptions): CreateAppResult {
  const framework = o.framework ?? 'react';
  const integration = o.integration ?? 'embedded';
  if (!NAME_RE.test(o.name ?? '')) throw new Error(`Nom invalide « ${o.name} » : minuscules, chiffres et tirets, commençant par une lettre (2 à 63 caractères).`);
  if (!(FRAMEWORKS as readonly string[]).includes(framework)) throw new Error(`Framework inconnu « ${framework} » (${FRAMEWORKS.join(', ')}).`);
  if (!(INTEGRATIONS as readonly string[]).includes(integration)) throw new Error(`Intégration inconnue « ${integration} » (${INTEGRATIONS.join(', ')}).`);
  if (integration !== 'embedded') throw new Error(`L'intégration « ${integration} » n'est pas encore disponible dans egen create : seule « embedded » (iframe) l'est.`);

  const template = `${framework}-${integration}`;
  const templateDir = join(o.templatesDir ?? join(PKG_ROOT, 'templates'), template);
  if (!existsSync(templateDir)) throw new Error(`Gabarit introuvable : ${template}`);

  const dir = resolve(o.dir ?? o.name);
  if (existsSync(dir) && readdirSync(dir).length > 0) throw new Error(`Le répertoire ${dir} existe et n'est pas vide : choisir un autre nom ou un autre répertoire.`);

  const require = createRequire(import.meta.url);
  const vars: Record<string, string> = {
    __NAME__: o.name,
    __TITLE__: o.title ?? titleOf(o.name),
    __SDK_VERSION__: o.sdkVersion ?? (require('@egen-civitas/sdk/package.json') as { version: string }).version,
    __EGEN_VERSION__: o.egenVersion ?? (JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8')) as { version: string }).version,
  };
  const substitute = (text: string) => text.replace(/__[A-Z_]+__/g, (m) => vars[m] ?? m);

  const files: string[] = [];
  for (const src of walk(templateDir)) {
    const rel = relative(templateDir, src).replace(/(^|[\\/])_gitignore$/, '$1.gitignore'); // npm ne publie pas les .gitignore
    const out = join(dir, rel);
    mkdirSync(dirname(out), { recursive: true });
    if (/\.(json|html|md|ts|tsx|vue|js|mjs)$|\.gitignore$/.test(rel)) writeFileSync(out, substitute(readFileSync(src, 'utf8')));
    else copyFileSync(src, out);
    files.push(rel);
  }
  return { dir, template, files: files.sort() };
}
