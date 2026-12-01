import { CAPABILITIES, CAPABILITY_IDS, REMOVED_CAPABILITIES } from './capabilities.js';
import { DEFAULT_LIMITS, EGEN_EMBED_PROTOCOL, ERROR_CODES } from './constants.js';

/**
 * Référence d'API GÉNÉRÉE depuis le catalogue `CAPABILITIES` (anti-dérive code/doc, SDK roadmap A3).
 * Fonction pure et déterministe : le même catalogue produit toujours le même texte.
 */
export function renderCapabilitiesReference(): string {
  const out: string[] = [];
  out.push('# Référence des capacités du protocole EGEN embarqué');
  out.push('');
  out.push('> **Fichier généré** depuis `CAPABILITIES` (`esm-embed-protocol`). Ne pas modifier à la main : `yarn workspace @egen-civitas/esm-embed-protocol docs:generate`.');
  out.push('');
  out.push(`Protocole : **${EGEN_EMBED_PROTOCOL}** · Capacités : **${CAPABILITY_IDS.length}**`);
  out.push('');
  out.push('## Résumé');
  out.push('');
  out.push('| Capacité | Version | Grant par défaut | Méthodes | Événements | Listes de grant |');
  out.push('|---|---|---|---|---|---|');
  for (const id of CAPABILITY_IDS) {
    const d = CAPABILITIES[id];
    const methods = Object.keys(d.methods).map((n) => `\`${n}\``).join(', ') || '—';
    const events = [...d.events.map((e) => `\`${e}\``), ...(d.dynamicEvents ? ['*(dynamiques)*'] : [])].join(', ') || '—';
    const lists = Object.keys(d.listKeys).map((k) => `\`${k}\``).join(', ') || '—';
    out.push(`| [\`${id}\`](#${id}) | ${d.version} | ${d.defaultGrant ? 'oui' : 'non'} | ${methods} | ${events} | ${lists} |`);
  }
  out.push('');
  for (const id of CAPABILITY_IDS) {
    const d = CAPABILITIES[id];
    out.push(`## ${id}`);
    out.push('');
    out.push(`- Version : ${d.version}`);
    out.push(`- Accordée par défaut : ${d.defaultGrant ? 'oui (lecture sans risque)' : 'non (approbation requise)'}`);
    out.push('');
    out.push('| Méthode | Sens |');
    out.push('|---|---|');
    for (const [name, md] of Object.entries(d.methods)) {
      out.push(`| \`${id}.${name}\` | ${(md.direction ?? 'app-to-host') === 'app-to-host' ? 'app → hôte' : 'hôte → app (rappel)'} |`);
    }
    if (d.events.length || d.dynamicEvents) {
      out.push('');
      out.push(`Événements : ${d.events.map((e) => `\`${e}\``).join(', ') || '—'}${d.dynamicEvents ? ' + sujets dynamiques filtrés par le grant' : ''}`);
    }
    const keys = Object.entries(d.listKeys);
    if (keys.length) {
      out.push('');
      out.push('| Liste de grant | Comparaison | Valeur par défaut |');
      out.push('|---|---|---|');
      for (const [k, mode] of keys) {
        const def = d.listDefaults[k] ?? [];
        out.push(`| \`${k}\` | ${mode} | ${def.length ? def.map((v) => `\`${v}\``).join(', ') : '*(vide)*'} |`);
      }
    }
    out.push('');
  }
  out.push('## Limites par défaut');
  out.push('');
  out.push('| Limite | Valeur |');
  out.push('|---|---|');
  for (const [k, v] of Object.entries(DEFAULT_LIMITS)) out.push(`| \`${k}\` | ${v} |`);
  out.push('');
  out.push('## Codes d\'erreur');
  out.push('');
  out.push(ERROR_CODES.map((c) => `\`${c}\``).join(', '));
  out.push('');
  out.push('## Capacités volontairement absentes');
  out.push('');
  out.push('| Capacité | Raison |');
  out.push('|---|---|');
  for (const [k, why] of Object.entries(REMOVED_CAPABILITIES)) out.push(`| \`${k}\` | ${why} |`);
  out.push('');
  return out.join('\n');
}
