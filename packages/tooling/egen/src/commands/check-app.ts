import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { checkEmbedApp } from '@egen-civitas/esm-embed-testing';

export type IssueLevel = 'error' | 'warn' | 'info';

export interface AppIssue {
  level: IssueLevel;
  /** Code stable (réutilisable en CI) : `N-*` natif, `E-*` embarqué, `D-*` dépréciation, `S-*` sécurité (SEC-10). */
  code: string;
  message: string;
  file?: string;
}

export interface CheckAppOptions {
  /** Racine du projet à vérifier (défaut : répertoire courant). */
  dir?: string;
  /** Chemin de la déclaration embarquée (défaut : `egen-config.json` ou `public/egen-config.json`). */
  config?: string;
  /** Origine du Shell (ex. `https://egen.exemple.org`) : active le contrôle d'intégration en iframe. */
  shellOrigin?: string;
  /** Interroge l'URL de l'app (en-têtes `frame-ancestors`, `X-Frame-Options`, `/egen-config.json`). */
  probe?: boolean;
  allowInsecureLocalhost?: boolean;
  fetchImpl?: typeof fetch;
}

export interface CheckAppReport {
  /** Natures détectées : une app native (Module Federation), embarquée (iframe), ou les deux. */
  kinds: Array<'native' | 'embedded'>;
  issues: AppIssue[];
}

const NPM_NAME = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;
const EXTS = ['.ts', '.tsx', '.js', '.jsx', '.mjs'];
/** Sections de `routes.json` dont chaque entrée référence un composant exporté par l'entrée de l'app. */
const NAMED_SECTIONS = new Set(['pages', 'extensions', 'modals', 'workspaces']);
const SOURCE_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.vue', '.svelte']);
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.git', 'coverage']);
// Un jeton d'authentification dans localStorage/sessionStorage est lisible par n'importe quel script de l'origine (SEC-10).
const TOKEN_STORAGE = /(?:localStorage|sessionStorage)\s*\.\s*setItem\s*\(\s*['"`][^'"`]*(?:token|jwt|bearer|secret)[^'"`]*['"`]/i;

/** Même transformation que la configuration de build (`rspack-config`) pour nommer le conteneur `var`. */
export const containerName = (name: string): string => name.replace(/[/\-@]/g, '_');

function readJson(file: string): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(readFileSync(file, 'utf8')) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

function resolveModule(base: string): string | undefined {
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const ext of EXTS) if (existsSync(base + ext)) return base + ext;
  for (const ext of EXTS) if (existsSync(join(base, `index${ext}`))) return join(base, `index${ext}`);
  return undefined;
}

interface ExportScan {
  names: Set<string>;
  /** `export * from '<paquet>'` non résolu : la liste d'exports n'est pas exhaustive. */
  incomplete: boolean;
}

/** Noms exportés (valeurs) d'un module, `export *` relatifs suivis ; analyse syntaxique, sans exécuter le code. */
function scanExports(file: string, scan: ExportScan = { names: new Set(), incomplete: false }, seen = new Set<string>()): ExportScan {
  if (seen.has(file) || seen.size > 50) return scan;
  seen.add(file);
  const kind = extname(file) === '.tsx' ? ts.ScriptKind.TSX : extname(file) === '.jsx' ? ts.ScriptKind.JSX : undefined;
  const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, kind);
  const exported = (n: ts.Node) => !!(ts.canHaveModifiers(n) && ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
  const isDefault = (n: ts.Node) => !!(ts.canHaveModifiers(n) && ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword));
  for (const st of sf.statements) {
    if (ts.isExportDeclaration(st)) {
      if (st.isTypeOnly) continue;
      if (st.exportClause && ts.isNamedExports(st.exportClause)) {
        for (const el of st.exportClause.elements) if (!el.isTypeOnly) scan.names.add(el.name.text);
      } else if (st.exportClause && ts.isNamespaceExport(st.exportClause)) {
        scan.names.add(st.exportClause.name.text);
      } else if (st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) {
        const spec = st.moduleSpecifier.text;
        const target = spec.startsWith('.') ? resolveModule(resolve(dirname(file), spec)) : undefined;
        if (target) scanExports(target, scan, seen);
        else scan.incomplete = true;
      }
    } else if (ts.isExportAssignment(st)) {
      scan.names.add('default');
    } else if (ts.isVariableStatement(st) && exported(st)) {
      for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) scan.names.add(d.name.text);
    } else if ((ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st) || ts.isEnumDeclaration(st)) && exported(st)) {
      if (isDefault(st)) scan.names.add('default');
      else if (st.name) scan.names.add(st.name.text);
    }
  }
  return scan;
}

function* walkSources(dir: string, depth = 0): Generator<string> {
  if (depth > 8) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) yield* walkSources(join(dir, entry.name), depth + 1);
    } else if (SOURCE_EXT.has(extname(entry.name)) && !/\.(test|spec)\./.test(entry.name)) {
      yield join(dir, entry.name);
    }
  }
}

function checkNative(dir: string, pkg: Record<string, any>, add: (i: AppIssue) => void): void {
  const name = pkg.name;
  if (typeof name !== 'string' || !name) add({ level: 'error', code: 'N-NAME', message: "package.json : « name » est obligatoire (il nomme le module et son conteneur)", file: 'package.json' });
  else if (!NPM_NAME.test(name)) add({ level: 'error', code: 'N-NAME', message: `package.json : « name » invalide pour npm (${name})`, file: 'package.json' });
  else if (!/^[A-Za-z_$][\w$]*$/.test(containerName(name))) add({ level: 'error', code: 'N-VAR', message: `Le conteneur \`var\` « ${containerName(name)} » (dérivé de « ${name} ») n'est pas un identifiant JavaScript valide : éviter les points dans le nom`, file: 'package.json' });

  if (typeof pkg.browser !== 'string' || !pkg.browser) add({ level: 'error', code: 'N-BROWSER', message: 'package.json : « browser » est obligatoire (chemin du bundle servi au navigateur, ex. dist/mon-app.js)', file: 'package.json' });
  else if (!pkg.browser.endsWith('.js')) add({ level: 'error', code: 'N-BROWSER', message: `package.json : « browser » doit désigner un fichier .js (${pkg.browser})`, file: 'package.json' });

  if (!pkg.peerDependencies || typeof pkg.peerDependencies !== 'object') add({ level: 'error', code: 'N-PEER', message: "package.json : « peerDependencies » est obligatoire — la configuration de build en déduit les dépendances partagées avec le Shell", file: 'package.json' });

  // `./start` : le build expose l'entrée source (`main`, ou `types` sans `browser`) sous ce nom ; elle doit exister.
  const entryField = typeof pkg.browser === 'string' ? pkg.main : (pkg.types ?? pkg.main);
  let entry: string | undefined;
  if (typeof entryField !== 'string' || !entryField) add({ level: 'error', code: 'N-START', message: "package.json : « main » doit désigner l'entrée source exposée sous « ./start » (ex. src/index.ts)", file: 'package.json' });
  else {
    entry = resolveModule(resolve(dir, entryField.replace(/\.d\.ts$/, '')));
    if (!entry) add({ level: 'error', code: 'N-START', message: `L'entrée « ${entryField} » (exposée sous « ./start ») est introuvable`, file: 'package.json' });
  }

  const routesFile = join(dir, 'src', 'routes.json');
  if (!existsSync(routesFile)) {
    add({ level: 'info', code: 'N-ROUTES', message: 'Pas de src/routes.json : aucune page, extension ni modale déclarée' });
    return;
  }
  const routes = readJson(routesFile);
  if (!routes.ok) return add({ level: 'error', code: 'N-ROUTES', message: `src/routes.json : JSON invalide (${routes.error})`, file: 'src/routes.json' });
  if (routes.value === null || typeof routes.value !== 'object' || Array.isArray(routes.value)) return add({ level: 'error', code: 'N-ROUTES', message: 'src/routes.json : un objet est attendu', file: 'src/routes.json' });

  const scan = entry ? scanExports(entry) : undefined;
  for (const [section, items] of Object.entries(routes.value as Record<string, unknown>)) {
    if (!Array.isArray(items)) continue;
    const names = new Set<string>();
    items.forEach((it, i) => {
      const where = `src/routes.json : ${section}[${i}]`;
      if (it === null || typeof it !== 'object') return add({ level: 'error', code: 'N-ROUTES', message: `${where} : objet attendu`, file: 'src/routes.json' });
      const { name: n, component } = it as { name?: unknown; component?: unknown };
      if (NAMED_SECTIONS.has(section)) {
        if (typeof n !== 'string' || !n) add({ level: 'error', code: 'N-ROUTES', message: `${where} : « name » est obligatoire`, file: 'src/routes.json' });
        else if (names.has(n)) add({ level: 'error', code: 'N-ROUTES', message: `${where} : « ${n} » est en double dans « ${section} »`, file: 'src/routes.json' });
        else names.add(n);
      }
      if (typeof component !== 'string' || !component) {
        if (NAMED_SECTIONS.has(section)) add({ level: 'error', code: 'N-ROUTES', message: `${where} : « component » est obligatoire`, file: 'src/routes.json' });
        return;
      }
      if (scan && !scan.names.has(component)) {
        add({
          level: scan.incomplete ? 'warn' : 'error',
          code: 'N-EXPORT',
          message: scan.incomplete
            ? `${where} : le composant « ${component} » n'est pas trouvé parmi les exports analysables de l'entrée (un « export * » externe empêche de conclure)`
            : `${where} : le composant « ${component} » n'est pas exporté par l'entrée de l'app (« ${entryField} »)`,
          file: 'src/routes.json',
        });
      }
    });
  }
}

async function checkEmbedded(dir: string, configPath: string, o: CheckAppOptions, add: (i: AppIssue) => void): Promise<void> {
  const rel = relative(dir, configPath) || configPath;
  const manifest = readJson(configPath);
  if (!manifest.ok) return add({ level: 'error', code: 'E-MANIFEST', message: `${rel} : JSON invalide (${manifest.error})`, file: rel });
  const embed = await checkEmbedApp({ manifest: manifest.value, shellOrigin: o.shellOrigin, probe: o.probe, allowInsecureLocalhost: o.allowInsecureLocalhost, fetchImpl: o.fetchImpl });
  for (const i of embed) add({ level: i.level, code: 'E-EMBED', message: i.message, file: rel });
  const m = manifest.value as Record<string, any>;
  if (embed.some((i) => i.level === 'error') && typeof m?.manifestVersion !== 'number') return;
  if (m?.manifestVersion === 1) add({ level: 'warn', code: 'E-MANIFEST-V1', message: 'manifestVersion 1 : le Shell accepte encore les deux versions ; migrer vers 2 (additif : description, publisher, sdk.range, provides…)', file: rel });

  // SEC-10 : sandbox sans effet sur une même origine, paramètres d'URL sensibles.
  const sandbox: string[] = Array.isArray(m?.iframe?.sandbox) ? m.iframe.sandbox : [];
  if (sandbox.includes('allow-scripts') && sandbox.includes('allow-same-origin')) {
    let sameOrigin = false;
    try {
      sameOrigin = !!o.shellOrigin && new URL(m.url).origin === new URL(o.shellOrigin).origin;
    } catch {
      /* URL invalides : déjà signalées par la validation du manifeste */
    }
    add({
      level: sameOrigin ? 'error' : 'warn',
      code: 'S-SANDBOX',
      message: sameOrigin
        ? "iframe.sandbox : allow-scripts + allow-same-origin sur la MÊME origine que le Shell — le bac à sable est sans effet, l'app peut le retirer"
        : "iframe.sandbox : allow-scripts + allow-same-origin annule l'isolation si l'app est un jour servie depuis l'origine du Shell ; ne les demander ensemble que si c'est indispensable",
      file: rel,
    });
  }
  if (m?.navigation && m.navigation.mode !== 'none' && !(Array.isArray(m.navigation.sensitiveParams) && m.navigation.sensitiveParams.length)) {
    add({ level: 'warn', code: 'S-SENSITIVE-PARAMS', message: "navigation.sensitiveParams absent : aucun paramètre d'URL n'est masqué dans l'URL du Core (jetons, identifiants…)", file: rel });
  }
}

function scanSources(dir: string, embedded: boolean, add: (i: AppIssue) => void): void {
  for (const file of walkSources(dir)) {
    let text: string;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const rel = relative(dir, file);
    if (/\bconnectToEgen\b/.test(text)) {
      add({ level: 'warn', code: 'D-CONNECT', message: "connectToEgen est conservé mais remplacé par connect() de @egen-civitas/sdk (retrait pas avant 2 versions mineures et 6 mois) : migrer à l'occasion", file: rel });
    }
    if (embedded && TOKEN_STORAGE.test(text)) {
      add({ level: 'warn', code: 'S-TOKEN-STORAGE', message: 'Jeton stocké dans localStorage/sessionStorage : lisible par tout script de l’origine ; préférer un cookie HttpOnly SameSite côté serveur', file: rel });
    }
  }
}

/** Vérifie une app EGEN : natives (liste G4), embarquée (`egen-embed-check`), dépréciations et contrôles SEC-10. */
export async function checkApp(o: CheckAppOptions = {}): Promise<CheckAppReport> {
  const dir = resolve(o.dir ?? process.cwd());
  const issues: AppIssue[] = [];
  const add = (i: AppIssue) => issues.push(i);
  const kinds: CheckAppReport['kinds'] = [];

  const pkgFile = join(dir, 'package.json');
  const pkg = existsSync(pkgFile) ? readJson(pkgFile) : undefined;
  if (pkg && !pkg.ok) {
    add({ level: 'error', code: 'N-PACKAGE', message: `package.json : JSON invalide (${pkg.error})`, file: 'package.json' });
    return { kinds, issues };
  }
  const pkgValue = pkg?.ok ? (pkg.value as Record<string, any>) : undefined;

  const configPath = o.config ? resolve(dir, o.config) : [join(dir, 'egen-config.json'), join(dir, 'public', 'egen-config.json')].find((p) => existsSync(p));
  if (o.config && configPath && !existsSync(configPath)) {
    add({ level: 'error', code: 'E-MANIFEST', message: `Déclaration introuvable : ${o.config}` });
    return { kinds, issues };
  }

  // Native : package.json avec le contrat Module Federation (browser) ou des routes ; sinon un projet embarqué ordinaire (Vite…).
  const looksNative = !!pkgValue && (typeof pkgValue.browser === 'string' || existsSync(join(dir, 'src', 'routes.json')) || !configPath);
  if (looksNative && pkgValue) {
    kinds.push('native');
    checkNative(dir, pkgValue, add);
  }
  if (configPath) {
    kinds.push('embedded');
    await checkEmbedded(dir, configPath, o, add);
  }
  if (!kinds.length) add({ level: 'error', code: 'N-NOTHING', message: `Rien à vérifier dans ${dir} : ni package.json, ni egen-config.json` });
  else scanSources(dir, kinds.includes('embedded'), add);
  return { kinds, issues };
}

export const hasErrors = (issues: AppIssue[]): boolean => issues.some((i) => i.level === 'error');
