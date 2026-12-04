import { connect } from '@egen-civitas/sdk';
import { expect, it } from 'vitest';

it("fonctionne sans Shell : l'app passe en mode autonome", async () => {
  const app = await connect({ moduleName: '__NAME__', mode: 'standalone', capabilities: ['locale'], standalone: { locale: 'fr' } });
  expect(app.mode).toBe('standalone');
  await expect(app.locale.get()).resolves.toBe('fr');
  app.close();
});
