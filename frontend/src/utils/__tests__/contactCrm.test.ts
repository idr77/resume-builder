// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONTACTS_STORAGE_KEY,
  addInteraction,
  createContact,
  deleteContactLocal,
  filterContacts,
  getContactFollowUpStatus,
  loadContacts,
  saveContacts,
  sortContacts,
  upsertContactLocal,
} from '../contactCrm';

const NOW = new Date(2026, 11, 18, 10, 0, 0);

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', createMemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('contactCrm — CRUD et persistance', () => {
  it('crée un contact avec des valeurs par défaut sûres', () => {
    const contact = createContact();

    expect(contact.id).toMatch(/^contact-/);
    expect(contact.name).toBe('');
    expect(contact.relationship).toBe('other');
    expect(contact.interactions).toEqual([]);
    expect(contact.createdAt).toBeTruthy();
    expect(contact.updatedAt).toBeTruthy();
  });

  it('gère upsert, suppression et persistance localStorage', () => {
    const first = createContact({ id: 'c1', name: 'Alice', company: 'Doctolib' });
    const second = createContact({ id: 'c2', name: 'Bruno' });

    expect(saveContacts([first])).toBe(true);
    expect(loadContacts()).toHaveLength(1);
    expect(loadContacts()[0].name).toBe('Alice');

    const appended = upsertContactLocal([first], second);
    expect(appended.map((c) => c.id)).toEqual(['c1', 'c2']);

    const updated = { ...first, name: 'Alice Martin' };
    const replaced = upsertContactLocal(appended, updated);
    expect(replaced).toHaveLength(2);
    expect(replaced[0].name).toBe('Alice Martin');

    const afterDelete = deleteContactLocal(replaced, 'c1');
    expect(afterDelete.map((c) => c.id)).toEqual(['c2']);

    saveContacts(afterDelete);
    expect(loadContacts().map((c) => c.id)).toEqual(['c2']);
    expect(localStorage.getItem(CONTACTS_STORAGE_KEY)).toContain('"Bruno"');
  });

  it('tolère un JSON corrompu ou une forme invalide dans localStorage', () => {
    localStorage.setItem(CONTACTS_STORAGE_KEY, '{not valid json');
    expect(loadContacts()).toEqual([]);

    localStorage.setItem(CONTACTS_STORAGE_KEY, '{"unexpected":"object"}');
    expect(loadContacts()).toEqual([]);

    localStorage.setItem(
      CONTACTS_STORAGE_KEY,
      JSON.stringify(['oops', null, { id: 'ok', name: 'Nadia', relationship: 'unknown' }])
    );
    const loaded = loadContacts();
    expect(loaded).toHaveLength(1);
    expect(loaded[0]).toMatchObject({
      id: 'ok',
      name: 'Nadia',
      relationship: 'other',
      interactions: [],
    });
  });
});

describe('contactCrm — interactions', () => {
  it('ajoute un échange et fait avancer lastContactDate uniquement si plus récent', () => {
    const contact = createContact({
      id: 'c1',
      lastContactDate: '2026-12-10',
      updatedAt: '2020-01-01T00:00:00.000Z',
    });

    const newer = addInteraction(contact, {
      id: 'i1',
      type: 'call',
      date: '2026-12-15',
      summary: 'Appel de suivi',
    });
    expect(newer.lastContactDate).toBe('2026-12-15');
    expect(newer.interactions).toHaveLength(1);
    expect(newer.updatedAt).not.toBe(contact.updatedAt);
    // Immutabilité
    expect(contact.interactions).toHaveLength(0);
    expect(contact.lastContactDate).toBe('2026-12-10');

    const older = addInteraction(newer, {
      id: 'i2',
      type: 'email',
      date: '2026-12-01',
      summary: 'Relance initiale',
    });
    expect(older.lastContactDate).toBe('2026-12-15');
    expect(older.interactions).toHaveLength(2);
  });

  it('ignore une date d’interaction invalide pour lastContactDate', () => {
    const contact = createContact({ id: 'c1', lastContactDate: '2026-12-10' });
    const next = addInteraction(contact, {
      id: 'i1',
      type: 'meeting',
      date: '2026-02-31',
      summary: 'Date impossible',
    });
    expect(next.lastContactDate).toBe('2026-12-10');
    expect(next.interactions).toHaveLength(1);
  });
});

describe('contactCrm — relances, filtre et tri', () => {
  it('calcule le statut de relance selon le jour local', () => {
    expect(getContactFollowUpStatus(createContact(), NOW)).toEqual({ state: 'none' });
    expect(
      getContactFollowUpStatus(createContact({ nextFollowUpDate: '2026-13-01' }), NOW)
    ).toEqual({ state: 'none' });
    expect(
      getContactFollowUpStatus(createContact({ nextFollowUpDate: '2026-12-20' }), NOW)
    ).toEqual({ state: 'upcoming', days: 2 });
    expect(
      getContactFollowUpStatus(createContact({ nextFollowUpDate: '2026-12-18' }), NOW)
    ).toEqual({ state: 'today', days: 0 });
    expect(
      getContactFollowUpStatus(createContact({ nextFollowUpDate: '2026-12-15' }), NOW)
    ).toEqual({ state: 'overdue', days: 3 });
  });

  it('filtre sur nom, entreprise, rôle et email sans tenir compte casse/accents', () => {
    const contacts = [
      createContact({
        id: 'c1',
        name: 'Élodie Martin',
        company: 'Société Générale',
        role: 'Recruteuse',
        email: 'Elodie@Example.com',
      }),
      createContact({ id: 'c2', name: 'Bruno Leroy', company: 'Alan', role: 'CTO' }),
    ];

    expect(filterContacts(contacts, 'elodie')).toHaveLength(1);
    expect(filterContacts(contacts, 'societe generale')[0].id).toBe('c1');
    expect(filterContacts(contacts, 'RECRUTEUSE')[0].id).toBe('c1');
    expect(filterContacts(contacts, 'example.com')[0].id).toBe('c1');
    expect(filterContacts(contacts, 'bruno')[0].id).toBe('c2');
    expect(filterContacts(contacts, 'introuvable')).toEqual([]);
    expect(filterContacts(contacts, '   ')).toHaveLength(2);
  });

  it('trie les relances en retard, aujourd’hui, à venir puis aucune, avec nom alphabétique', () => {
    const contacts = [
      createContact({ id: 'z', name: 'Zoe' }),
      createContact({ id: 'a', name: 'Alice', nextFollowUpDate: '2026-12-20' }),
      createContact({ id: 'y', name: 'Yann', nextFollowUpDate: '2026-12-18' }),
      createContact({ id: 'b', name: 'Bob', nextFollowUpDate: '2026-12-15' }),
      createContact({ id: 'an', name: 'Anna', nextFollowUpDate: '2026-12-16' }),
    ];

    expect(sortContacts(contacts, NOW).map((c) => c.name)).toEqual([
      'Anna',
      'Bob',
      'Yann',
      'Alice',
      'Zoe',
    ]);
  });
});
