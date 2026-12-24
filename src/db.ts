import Dexie, { type Table, type Transaction } from 'dexie';
import type { Food, Recipe, MealEntry, HistoryEntry, WeightEntry, UserProfile, OffProduct } from './types';
import { newId, rekey, stampLegacy } from './sync/identity';
import { SYNC_TABLES, type SyncRow, type Tables } from './sync/types';

/** Set on the transactions that apply remote data, so that they do not count as local edits. */
export const fromSync = new WeakSet<Transaction>();
const changeListeners = new Set<() => void>();
export function onLocalChange(fn: () => void) { changeListeners.add(fn); }

class MangerDB extends Dexie {
  foods!: Table<Food, number>;
  recipes!: Table<Recipe, number>;
  mealEntries!: Table<MealEntry, number>;
  history!: Table<HistoryEntry, number>;
  weightEntries!: Table<WeightEntry, number>;
  profile!: Table<UserProfile, number>;
  offProducts!: Table<OffProduct, number>;
  syncMeta!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super('MangerDB');
    this.version(1).stores({
      foods: 'id, name, category',
      recipes: '++id, name',
      mealEntries: '++id, date, meal',
      history: '++id, &date',
      weightEntries: '++id, date',
      profile: '++id',
    });
    this.version(2).stores({
      foods: 'id, name, category',
      recipes: '++id, name',
      mealEntries: '++id, date, meal',
      history: '++id, &date',
      weightEntries: '++id, date',
      profile: '++id',
      offProducts: '++id, nameLower',
    });
    // v3: reverts broken primary-key migration — restores ++id schema
    this.version(3).stores({
      offProducts: '++id, nameLower',
    }).upgrade(tx => tx.table('offProducts').clear());
    // v4: ids that are unique across devices, and an edit stamp on every row
    this.version(4).stores({ syncMeta: 'key' }).upgrade(async tx => {
      const old: Partial<Tables> = {};
      for (const t of SYNC_TABLES) old[t] = await tx.table(t).toArray();
      const next = stampLegacy(rekey(old));
      for (const t of SYNC_TABLES) {
        await tx.table(t).clear();
        await tx.table(t).bulkPut(next[t]);
      }
    });
    // v5: weights, history and profile no longer ship with the app, so the ones already here count as real data
    this.version(5).stores({}).upgrade(async tx => {
      for (const t of ['weightEntries', 'history', 'profile']) {
        await tx.table(t).filter(r => !r.updatedAt).modify({ updatedAt: 1 });
      }
    });

    for (const name of SYNC_TABLES) {
      const table = this.table<SyncRow, number>(name);
      const changed = (tx: Transaction) => {
        if (!fromSync.has(tx)) tx.on('complete', () => changeListeners.forEach(fn => fn()));
      };
      table.hook('creating', (key, row, tx) => {
        row.updatedAt ??= Date.now();
        changed(tx);
        if (key === undefined) return newId();
      });
      table.hook('updating', (mods, _key, row, tx) => {
        changed(tx);
        // Replacing a whole row without its date lists it here as undefined: it still needs a new one.
        if ((mods as Partial<SyncRow>).updatedAt !== undefined) return;
        return { updatedAt: Math.max(Date.now(), (row.updatedAt ?? 0) + 1) };
      });
      table.hook('deleting', (_key, _row, tx) => changed(tx));
    }
  }
}

export const db = new MangerDB();
