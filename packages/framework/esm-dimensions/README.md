# @egen-civitas/esm-dimensions

Moteur générique de dimensions. Architecture : [`docs/dimensions/ARCHITECTURE.md`](../../../docs/dimensions/ARCHITECTURE.md).

```ts
const system = createDimensionSystem({ sources: { config }, settings: { urlSync: true }, ports: { access } });
await system.start();
system.select('sites', 'lyon');
system.execute({ type: 'createInstance', instance: { id: 'paris', templateId: 'sites', version: '1.0.0', name: 'Paris' } });
```
