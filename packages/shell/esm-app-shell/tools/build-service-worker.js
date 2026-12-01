/**
 * Build du service worker Workbox (`src/service-worker/`) vers `dist/service-worker.js`.
 *
 * Le SW n'est PAS bundlé par la config rspack principale : il tourne dans un contexte
 * `ServiceWorkerGlobalScope` (target `webworker`), sans DOM ni modules ES — un fichier unique.
 *
 * `self.__WB_MANIFEST` (lu par `constants.ts` pour le précache du shell) est injecté ici, après
 * compilation, à partir des fichiers réellement présents dans `dist/` — c'est pourquoi ce script
 * doit tourner APRÈS le build principal.
 *
 * Usage : `node tools/build-service-worker.js [production|development]`
 */
const { rspack } = require('@rspack/core');
const { resolve, join, relative } = require('path');
const { readdirSync, statSync, readFileSync, writeFileSync, existsSync } = require('fs');

const pkgDir = resolve(__dirname, '..');
const mode = process.argv[2] || process.env.NODE_ENV || 'production';
const isProd = mode === 'production';
// Même règle que rspack.config.js : production → dist/, développement → lib/.
const distDir = resolve(pkgDir, isProd ? 'dist' : 'lib');

// Fichiers précachés : les assets statiques du shell à la racine de dist/ + fonts/ + assets/.
// Les apps (sous-dossiers copiés en dev, ou servies à part en prod) ne sont PAS précachées ici :
// elles passent par le mécanisme `onImportMapChanged` → *.buildmanifest.json.
const PRECACHE_EXTENSIONS = /\.(?:m?js|css|html|json|webmanifest|png|svg|ico|woff2?|txt)$/i;
const PRECACHE_EXCLUDE = /^(?:service-worker\.js|.*\.map|.*\.br|.*\.gz|.*\.LICENSE\.txt)$/i;
const PRECACHE_DIRS = ['', 'fonts', 'assets'];

function collectPrecacheEntries() {
  const entries = [];
  for (const dir of PRECACHE_DIRS) {
    const absDir = resolve(distDir, dir);
    if (!existsSync(absDir)) continue;
    for (const file of readdirSync(absDir)) {
      const abs = join(absDir, file);
      if (!statSync(abs).isFile()) continue;
      const rel = relative(distDir, abs).split('\\').join('/');
      if (!PRECACHE_EXTENSIONS.test(file) || PRECACHE_EXCLUDE.test(file)) continue;
      entries.push({ url: rel, revision: null });
    }
  }
  // L'ordre n'a pas d'importance, mais un tri rend le manifeste déterministe.
  return entries.sort((a, b) => a.url.localeCompare(b.url));
}

const config = {
  mode,
  target: 'webworker',
  entry: resolve(pkgDir, 'src/service-worker/index.ts'),
  output: {
    path: distDir,
    filename: 'service-worker.js',
    publicPath: '',
    // Le SW ne doit jamais dépendre du chunk loading du runtime web.
    enabledChunkLoadingTypes: [],
    iife: true,
  },
  devtool: false,
  module: {
    rules: [
      {
        test: /\.(j|t)sx?$/,
        use: [{ loader: 'builtin:swc-loader' }],
      },
    ],
  },
  resolve: {
    extensions: ['.ts', '.tsx', '.js', '.jsx'],
    extensionAlias: { '.js': ['.ts', '.js'] },
    fallback: {
      http: false,
      stream: false,
      https: false,
      zlib: false,
      url: false,
    },
  },
  optimization: {
    minimize: isProd,
    splitChunks: false,
  },
  plugins: [
    new rspack.DefinePlugin({
      'process.env.NODE_ENV': JSON.stringify(mode),
    }),
  ],
};

rspack(config, (err, stats) => {
  if (err) {
    console.error('[service-worker] build failed:', err);
    process.exit(1);
  }
  if (stats.hasErrors()) {
    console.error(stats.toString({ colors: true, errors: true, warnings: false }));
    process.exit(1);
  }

  const manifest = collectPrecacheEntries();
  const swPath = resolve(distDir, 'service-worker.js');
  if (!existsSync(distDir)) {
    console.warn(`[service-worker] ${distDir} absent — lancer d'abord le build ${mode} du shell.`);
    process.exit(1);
  }
  const banner = `self.__WB_MANIFEST=${JSON.stringify(manifest)};\n`;
  writeFileSync(swPath, banner + readFileSync(swPath, 'utf8'));

  console.log(
    `[service-worker] ${mode === 'production' ? 'dist' : 'lib'}/service-worker.js built (${mode}) — ${manifest.length} precache entries.`,
  );
});
