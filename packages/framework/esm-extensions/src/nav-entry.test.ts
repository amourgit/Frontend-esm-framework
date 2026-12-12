import { describe, expect, it } from 'vitest';
import {
  isNavEntryMeta,
  TOPBAR_NAV_SLOT,
  type NavEntryMeta,
} from './nav-entry';

const base: NavEntryMeta = { section: 'annuaire', label: 'Contacts', route: 'annuaire/contacts' };

describe('slots de navigation', () => {
  it('le nom officiel ne désigne aucun niveau', () => {
    expect(TOPBAR_NAV_SLOT).toBe('topbar-nav-slot');
    expect(TOPBAR_NAV_SLOT).not.toMatch(/level\d/i);
  });
});

describe('isNavEntryMeta', () => {
  it('accepte une entrée minimale, sans group (lien simple)', () => {
    expect(isNavEntryMeta(base)).toBe(true);
  });

  it('accepte une entrée complète avec group et sectionRoute', () => {
    expect(
      isNavEntryMeta({ ...base, group: 'collab', sectionRoute: 'annuaire' }),
    ).toBe(true);
  });

  it.each(['section', 'label', 'route'])('refuse une entrée sans %s', (key) => {
    expect(isNavEntryMeta({ ...base, [key]: '' })).toBe(false);
    const { [key as keyof NavEntryMeta]: _omitted, ...rest } = base;
    expect(isNavEntryMeta(rest)).toBe(false);
  });

  it('refuse un group ou un sectionRoute mal typés', () => {
    expect(isNavEntryMeta({ ...base, group: '' })).toBe(false);
    expect(isNavEntryMeta({ ...base, group: 3 })).toBe(false);
    expect(isNavEntryMeta({ ...base, sectionRoute: '' })).toBe(false);
  });

  it('refuse null, undefined et les valeurs non objet', () => {
    expect(isNavEntryMeta(null)).toBe(false);
    expect(isNavEntryMeta(undefined)).toBe(false);
    expect(isNavEntryMeta('annuaire')).toBe(false);
  });
});

describe('anciennes clés', () => {
  it('ignore une clé `workspaces` : la visibilité relève désormais de `meta.dimensions`', () => {
    expect(isNavEntryMeta({ ...base, workspaces: ['intranet'] })).toBe(true);
  });
});
