# __TITLE__

Application EGEN embarquée (Vue 3 + Vite), créée avec `egen create`.

```bash
yarn install
yarn dev      # http://localhost:5173
yarn test     # fonctionne sans Shell (mode autonome)
yarn check    # egen check-app : déclaration, sécurité, dépréciations
```

- `public/egen-config.json` : la déclaration de l'app (**à servir à `/egen-config.json`**). Remplacer `url` par l'URL réelle.
- `src/egen.ts` : connexion au Shell ; `VITE_EGEN_SHELL_ORIGIN` fixe l'origine exacte du Shell.
- Les droits (`capabilities`) sont une *demande* : l'opérateur du Shell décide de ce qui est accordé (`yarn check` signale les écarts évidents).
