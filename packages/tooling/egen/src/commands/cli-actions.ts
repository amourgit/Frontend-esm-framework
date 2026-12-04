import { checkApp, hasErrors, type AppIssue, type CheckAppOptions } from './check-app';
import { createApp, FRAMEWORKS, INTEGRATIONS, type CreateAppOptions } from './create';
import { validateManifestFile, type ValidateManifestOptions } from './manifest';

export interface Out {
  write(text: string): void;
}

const MARK: Record<AppIssue['level'], string> = { error: '✖', warn: '⚠', info: 'ℹ' };

/** Lignes lisibles (`✖ code  message  (fichier)`), sans couleur : sûr en CI et dans les journaux. */
export function formatIssues(issues: AppIssue[]): string {
  return issues.map((i) => `${MARK[i.level]} ${i.level.padEnd(5)} ${i.code.padEnd(18)} ${i.message}${i.file ? `  (${i.file})` : ''}`).join('\n');
}

export interface CheckAppArgs extends CheckAppOptions {
  path?: string;
  json?: boolean;
  /** Les avertissements font aussi échouer la commande (CI). */
  strict?: boolean;
}

/** `egen check-app` — code de sortie : 1 s'il y a une erreur (ou un avertissement avec `--strict`), 0 sinon. */
export async function runCheckApp(args: CheckAppArgs, out: Out = process.stdout): Promise<number> {
  const report = await checkApp({ ...args, dir: args.path ?? args.dir });
  const failed = hasErrors(report.issues) || (!!args.strict && report.issues.some((i) => i.level === 'warn'));
  if (args.json) {
    out.write(`${JSON.stringify({ ...report, ok: !failed }, null, 2)}\n`);
  } else {
    if (report.issues.length) out.write(`${formatIssues(report.issues)}\n`);
    const kinds = report.kinds.length ? report.kinds.join(' + ') : 'aucune';
    const count = (l: AppIssue['level']) => report.issues.filter((i) => i.level === l).length;
    out.write(`${failed ? '✖ Échec' : '✔ OK'} — app ${kinds} : ${count('error')} erreur(s), ${count('warn')} avertissement(s)\n`);
  }
  return failed ? 1 : 0;
}

export interface ManifestValidateArgs extends ValidateManifestOptions {
  json?: boolean;
}

/** `egen manifest validate` — code de sortie : 1 si la déclaration est invalide. */
export function runManifestValidate(args: ManifestValidateArgs, out: Out = process.stdout): number {
  const report = validateManifestFile(args);
  if (args.json) out.write(`${JSON.stringify(report, null, 2)}\n`);
  else {
    if (report.issues.length) out.write(`${formatIssues(report.issues)}\n`);
    out.write(report.valid ? `✔ Déclaration valide (manifestVersion ${report.version ?? '?'}) — ${report.file}\n` : `✖ Déclaration invalide — ${report.file}\n`);
  }
  return report.valid ? 0 : 1;
}

/** `egen create` — code de sortie : 1 si le projet n'a pas pu être créé (message explicite sur la sortie d'erreur). */
export function runCreate(args: CreateAppOptions, out: Out = process.stdout, err: Out = process.stderr): number {
  try {
    const r = createApp(args);
    out.write(`✔ Projet créé (${r.template}) — ${r.dir}\n${r.files.map((f) => `  ${f}`).join('\n')}\n\nÉtapes suivantes :\n  cd ${args.dir ?? args.name}\n  yarn install && yarn check\n`);
    return 0;
  } catch (e) {
    err.write(`✖ ${(e as Error).message}\n`);
    return 1;
  }
}

export const CREATE_FRAMEWORKS = FRAMEWORKS;
export const CREATE_INTEGRATIONS = INTEGRATIONS;
