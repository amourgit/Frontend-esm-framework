import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PUBLIC_ENV_PREFIXES, isPublicEnvKey, resolvePublicEnv } from './index';

describe('isPublicEnvKey — préfixes publics', () => {
  it('ne publie que le préfixe de développement', () => {
    expect(PUBLIC_ENV_PREFIXES).toEqual(['EGEN_DEV_']);
  });

  it.each(['EGEN_DEV_NO_AUTH', 'EGEN_DEV_AUTRE'])('publie %s', (key) => {
    expect(isPublicEnvKey(key)).toBe(true);
  });

  // Le « _ » final du préfixe est obligatoire : une variable voisine ne doit pas être publiée par accident.
  // Les anciennes variables EGEN_CTX_* (ancien système d'espaces et de sites) ne sont plus transmises.
  it.each(['EGEN_DEVX_MODE', 'EGEN_DEV', 'EGEN_SECRET', 'MY_EGEN_DEV_MODE', 'EGEN_CTX_MODE', 'EGEN_CTX_PERSIST_URL'])(
    'ne publie pas %s',
    (key) => {
      expect(isPublicEnvKey(key)).toBe(false);
    },
  );
});

describe('resolvePublicEnv — variables EGEN_DEV_*', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'egen-dev-env-'));
    // loadMonorepoEnv ne lit les .env que depuis une racine de monorepo (package.json avec `workspaces`).
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'racine-test', workspaces: ['packages/*'] }));
    // Les variables du process ont le dernier mot : on isole le test de l'environnement de la machine.
    for (const key of Object.keys(process.env)) {
      if (key.startsWith('EGEN_DEV_') || key.startsWith('EGEN_CTX_')) vi.stubEnv(key, undefined as unknown as string);
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  it('applique le défaut sûr du framework (bypass désactivé) quand le consommateur ne dit rien', () => {
    delete process.env.EGEN_DEV_NO_AUTH;
    expect(resolvePublicEnv(root).EGEN_DEV_NO_AUTH).toBe('false');
  });

  it('laisse le .env du consommateur surcharger le défaut', () => {
    delete process.env.EGEN_DEV_NO_AUTH;
    writeFileSync(join(root, '.env'), 'EGEN_DEV_NO_AUTH=true\n');
    expect(resolvePublicEnv(root).EGEN_DEV_NO_AUTH).toBe('true');
  });

  it('laisse process.env avoir le dernier mot', () => {
    writeFileSync(join(root, '.env'), 'EGEN_DEV_NO_AUTH=true\n');
    vi.stubEnv('EGEN_DEV_NO_AUTH', 'false');
    expect(resolvePublicEnv(root).EGEN_DEV_NO_AUTH).toBe('false');
  });

  it('ne laisse passer ni une variable voisine, ni une ancienne variable EGEN_CTX_*', () => {
    writeFileSync(join(root, '.env'), 'EGEN_DEVX_MODE=full\nEGEN_CTX_MODE=full\n');
    const env = resolvePublicEnv(root);
    expect(env).not.toHaveProperty('EGEN_DEVX_MODE');
    expect(env).not.toHaveProperty('EGEN_CTX_MODE');
  });
});
