// Entrée partagée par le shell (Module Federation) : c'est elle que les apps reçoivent à l'exécution à la place de
// `index.ts`. Elle doit donc exporter AU MOINS tout ce qu'exporte `index.ts` (vérifié par `entries.test.ts`), sinon
// une app compile mais meurt au chargement (`x is not a function`).
export * from '@egen-civitas/esm-api';
export * from '@egen-civitas/esm-config';
export * from '@egen-civitas/esm-context';
export * from '@egen-civitas/esm-dynamic-loading';
export * from '@egen-civitas/esm-data-api';
export * from '@egen-civitas/esm-dimensions';
export * from '@egen-civitas/esm-error-handling';
export * from '@egen-civitas/esm-expression-evaluator';
export * from '@egen-civitas/esm-extensions';
export * from '@egen-civitas/esm-feature-flags';
export * from '@egen-civitas/esm-globals';
export * from '@egen-civitas/esm-matching';
export * from '@egen-civitas/esm-navigation';
export * from '@egen-civitas/esm-offline';
export * from '@egen-civitas/esm-platform';
export * from '@egen-civitas/esm-react-utils';
export * from '@egen-civitas/esm-regions';
export * from '@egen-civitas/esm-routes';
export * from '@egen-civitas/esm-state';
export * from '@egen-civitas/esm-translations';
export * from '@egen-civitas/esm-utils';
