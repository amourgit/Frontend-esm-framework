// Copie le bundle navigateur du SDK (ESM autonome, sans import nu) à côté de la page : l'import map le référence.
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve('@egen-civitas/sdk/package.json'));
mkdirSync('public/vendor', { recursive: true });
copyFileSync(join(pkgDir, 'dist/bundle/egen-sdk.js'), 'public/vendor/egen-sdk.js');
process.stdout.write('public/vendor/egen-sdk.js\n');
