import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ERROR_CODES, type ErrorCodeDefinition } from './error-codes.js';

/** Une ligne de l'annexe E : `| `CODE` / `CODE2` | origine, origine | sens | nouvel essai |`. */
interface AnnexRow {
  codes: string[];
  origin: string[];
  meaning: string;
  retry: string;
}

function readAnnex(): AnnexRow[] {
  const here = dirname(fileURLToPath(import.meta.url));
  const raw = readFileSync(join(here, '__fixtures__', 'annexe-e-codes.md'), 'utf8');
  const rows: AnnexRow[] = [];
  for (const line of raw.split('\n')) {
    if (!line.startsWith('| `')) continue;
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cells.length !== 4) throw new Error(`Ligne d'annexe inattendue : ${line}`);
    rows.push({
      codes: [...cells[0].matchAll(/`([A-Z_]+)`/g)].map((m) => m[1]),
      origin: cells[1].split(',').map((o) => o.trim().toLowerCase()),
      meaning: cells[2],
      retry: cells[3].replace(/\*\*/g, ''),
    });
  }
  return rows;
}

const annex = readAnnex();
const annexCodes = annex.flatMap((r) => r.codes);

describe('ERROR_CODES et annexe E', () => {
  it("l'annexe copiée contient bien 33 lignes et 34 codes distincts", () => {
    expect(annex).toHaveLength(33);
    expect(annexCodes).toHaveLength(34);
    expect(new Set(annexCodes).size).toBe(34);
  });

  it('contient exactement les codes de l’annexe E : aucun oublié, aucun en trop', () => {
    expect(Object.keys(ERROR_CODES).sort()).toEqual([...annexCodes].sort());
  });

  it.each(annex.flatMap((row) => row.codes.map((code) => [code, row] as const)))(
    '%s : origine, sens et réessai conformes à la ligne de l’annexe',
    (code, row) => {
      const def: ErrorCodeDefinition = ERROR_CODES[code as keyof typeof ERROR_CODES];
      expect(def.origin.map((o) => o.toLowerCase())).toEqual(row.origin);
      expect(def.meaning).toBe(row.meaning);
      expect(def.retry).toBe(row.retry);
    },
  );

  it('`retryable` découle du texte : « Non… » = no, « Oui… » = yes, sinon conditional', () => {
    for (const [code, def] of Object.entries(ERROR_CODES) as [string, ErrorCodeDefinition][]) {
      const expected = def.retry.startsWith('Non') ? 'no' : def.retry.startsWith('Oui') ? 'yes' : 'conditional';
      expect(def.retryable, code).toBe(expected);
    }
  });

  it('chaque code est en MAJUSCULES_SOULIGNÉES et a au moins une origine', () => {
    for (const [code, def] of Object.entries(ERROR_CODES)) {
      expect(code).toMatch(/^[A-Z][A-Z_]+$/);
      expect(def.origin.length).toBeGreaterThan(0);
    }
  });
});
