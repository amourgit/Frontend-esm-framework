import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PUBLIC_ENV_PREFIXES, isPublicEnvKey, resolvePublicEnv } from './index';

describe('isPublicEnvKey — préfixes publics', () => {
  it('contient le préfixe du système de contexte', () => {
    expect(PUBLIC_ENV_PREFIXES).toContain('EGEN_CTX_');
  });

  it.each(['EGEN_DEV_NO_AUTH', 'EGEN_TENANT_MODE', 'EGEN_CTX_MODE', 'EGEN_CTX_PERSIST_URL'])('publie %s', (key) => {
    expect(isPublicEnvKey(key)).toBe(true);
  });

  // Le « _ » final du préfixe est obligatoire : une variable voisine ne doit pas être publiée par accident.
  it.each(['EGEN_CTXX_MODE', 'EGEN_CTX', 'EGEN_SECRET', 'MY_EGEN_CTX_MODE'])('ne publie pas %s', (key) => {
    expect(isPublicEnvKey(key)).toBe(false);
  });
});

describe('resolvePublicEnv — variables EGEN_CTX_*', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'egen-ctx-env-'));
    // loadMonorepoEnv ne lit les .env que depuis une racine de monorepo (package.json avec `workspaces`).
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'racine-test', workspaces: ['packages/*'] }));
    // Les variables du process ont le dernier mot : on isole le test de l'environnement de la machine.
    for (const key of Object.keys(process.env)) {
      if (key.startsWith('EGEN_CTX_')) vi.stubEnv(key, undefined as unknown as string);
    }
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  it('applique le défaut sûr du framework (mode « off ») quand le consommateur ne dit rien', () => {
    delete process.env.EGEN_CTX_MODE;
    expect(resolvePublicEnv(root).EGEN_CTX_MODE).toBe('off');
  });

  it('laisse le .env du consommateur surcharger le défaut', () => {
    delete process.env.EGEN_CTX_MODE;
    writeFileSync(join(root, '.env'), 'EGEN_CTX_MODE=full\nEGEN_CTX_DEFAULT_SPACE=espace-a\n');
    const env = resolvePublicEnv(root);
    expect(env.EGEN_CTX_MODE).toBe('full');
    expect(env.EGEN_CTX_DEFAULT_SPACE).toBe('espace-a');
  });

  it('laisse process.env avoir le dernier mot', () => {
    writeFileSync(join(root, '.env'), 'EGEN_CTX_MODE=full\n');
    vi.stubEnv('EGEN_CTX_MODE', 'spaces');
    expect(resolvePublicEnv(root).EGEN_CTX_MODE).toBe('spaces');
  });

  it('ne laisse pas passer une variable voisine non publique', () => {
    writeFileSync(join(root, '.env'), 'EGEN_CTXX_MODE=full\nEGEN_CTX_MODE=off\n');
    delete process.env.EGEN_CTX_MODE;
    expect(resolvePublicEnv(root)).not.toHaveProperty('EGEN_CTXX_MODE');
  });
});
