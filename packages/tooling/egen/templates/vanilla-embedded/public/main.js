import { connect } from '@egen-civitas/sdk';

// Origines EXACTES du Shell (jamais `*`). Hors Shell, l'app passe en mode autonome.
const egen = await connect({
  moduleName: '__NAME__',
  hostOrigins: ['http://localhost:8081'],
  capabilities: ['locale', 'navigation', 'lifecycle', 'notifications'],
});

document.documentElement.lang = await egen.locale.get();
document.getElementById('mode').textContent = `Mode : ${egen.mode}`;
const save = document.getElementById('save');
save.hidden = false;
save.addEventListener('click', () => egen.notify({ kind: 'success', title: 'Enregistré' }));
window.addEventListener('pagehide', () => egen.close());
