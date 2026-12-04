import { useEgen, useEgenLocale, useEgenNotify } from '@egen-civitas/sdk/react';

export function App() {
  const egen = useEgen();
  const { value: locale } = useEgenLocale();
  const { notify } = useEgenNotify();
  return (
    <main lang={locale}>
      <h1>__TITLE__</h1>
      <p>Mode : {egen.mode}</p>
      <button onClick={() => void notify({ kind: 'success', title: 'Enregistré' })}>Enregistrer</button>
    </main>
  );
}
