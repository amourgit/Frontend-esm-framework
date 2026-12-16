/**
 * Mémoire bornée des derniers instantanés. Une `ref` n'est valable que pour **son** instantané :
 * la retrouver vérifie que l'élément est encore là et que c'est toujours le même (même rôle, même
 * nom). Sinon `STALE_REF` : l'agent relit l'écran plutôt que d'agir sur un élément qu'il croit
 * connaître. Les éléments sont tenus par `WeakRef` : la mémoire ne retient pas le DOM.
 */

export interface SnapshotEntry {
  element: WeakRef<Element>;
  role: string;
  /** `null` pour un contenu masqué : seul le rôle est alors comparé. */
  name: string | null;
}

export type RefResolution = { ok: true; element: Element } | { ok: false; code: 'STALE_REF'; message: string };

export class SnapshotStore {
  private readonly snapshots = new Map<string, Map<string, SnapshotEntry>>();

  constructor(private readonly capacity: number) {}

  remember(snapshotId: string, entries: Map<string, SnapshotEntry>): void {
    this.snapshots.set(snapshotId, entries);
    while (this.snapshots.size > this.capacity) {
      this.snapshots.delete(this.snapshots.keys().next().value as string);
    }
  }

  refFor(snapshotId: string, element: Element): string | undefined {
    for (const [ref, entry] of this.snapshots.get(snapshotId) ?? []) {
      if (entry.element.deref() === element) return ref;
    }
    return undefined;
  }

  resolve(
    snapshotId: string,
    ref: string,
    current: (element: Element) => { role: string | null; name: string | null },
  ): RefResolution {
    const stale = (message: string): RefResolution => ({ ok: false, code: 'STALE_REF', message });
    const entries = this.snapshots.get(snapshotId);
    if (!entries) return stale('Instantané inconnu ou trop ancien : relire l’écran');
    const entry = entries.get(ref);
    if (!entry) return stale('Référence inconnue de cet instantané : relire l’écran');
    const element = entry.element.deref();
    if (!element?.isConnected) return stale('L’élément a disparu de l’écran : relire l’écran');
    const now = current(element);
    if (now.role !== entry.role || (entry.name !== null && now.name !== entry.name)) {
      return stale('L’élément a changé : relire l’écran');
    }
    return { ok: true, element };
  }
}
