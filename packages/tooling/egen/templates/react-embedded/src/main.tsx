import { EgenProvider } from '@egen-civitas/sdk/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { egenOptions } from './egen';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <EgenProvider options={egenOptions} loading={<p>Connexion au Shell…</p>}>
      <App />
    </EgenProvider>
  </StrictMode>,
);
