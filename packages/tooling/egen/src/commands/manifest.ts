import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateManifest } from '@egen-civitas/esm-embed-protocol';
import type { AppIssue } from './check-app';

export interface ValidateManifestOptions {
  /** Chemin de la déclaration (défaut : `egen-config.json` du répertoire courant). */
  file?: string;
  allowInsecureLocalhost?: boolean;
}

export interface ManifestReport {
  file: string;
  valid: boolean;
  /** `1` ou `2` quand la version est lisible. */
  version?: number;
  issues: AppIssue[];
}

/** Valide une déclaration `egen-config.json` avec `validateManifest` (la même validation que le Shell). */
export function validateManifestFile(o: ValidateManifestOptions = {}): ManifestReport {
  const file = resolve(o.file ?? 'egen-config.json');
  const issues: AppIssue[] = [];
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    const missing = (e as NodeJS.ErrnoException).code === 'ENOENT';
    issues.push({ level: 'error', code: 'E-MANIFEST', message: missing ? `Fichier introuvable : ${file}` : `JSON invalide (${(e as Error).message})`, file });
    return { file, valid: false, issues };
  }
  const version = typeof (raw as { manifestVersion?: unknown } | null)?.manifestVersion === 'number' ? (raw as { manifestVersion: number }).manifestVersion : undefined;
  const r = validateManifest(raw, { allowInsecureLocalhost: o.allowInsecureLocalhost });
  if (!r.ok) {
    for (const message of r.errors) issues.push({ level: 'error', code: 'E-MANIFEST', message, file });
    return { file, valid: false, version, issues };
  }
  if (version === 1) issues.push({ level: 'warn', code: 'E-MANIFEST-V1', message: 'manifestVersion 1 : accepté, mais migrer vers 2 (additif : description, publisher, sdk.range, provides…)', file });
  return { file, valid: true, version, issues };
}
