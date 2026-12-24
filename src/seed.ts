import Dexie from 'dexie';
import { db, fromSync } from './db';
import { repairedRecipes, seedTables } from './sync/identity';
import { SYNC_TABLES, type SyncRow } from './sync/types';

export async function seedIfEmpty() {
  await db.transaction('rw', SYNC_TABLES.map(t => db.table(t)), async () => {
    if (await db.foods.count() > 0) return;
    const seed = seedTables();
    for (const t of SYNC_TABLES) await db.table(t).bulkPut(seed[t]);
  });
}

/** Until 2.12.2 the example recipes gave wrong calories. */
export async function repairExamples() {
  await db.transaction('rw', db.recipes, async () => {
    fromSync.add(Dexie.currentTransaction);
    const repaired = repairedRecipes(await db.recipes.toArray() as SyncRow[]);
    // Delete then add: replacing a row in place would date it as an edit made now.
    await db.table('recipes').bulkDelete(repaired.map(r => r.id));
    await db.table('recipes').bulkAdd(repaired);
  });
}
