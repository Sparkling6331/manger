import { db } from './db';
import { seedTables } from './sync/identity';
import { SYNC_TABLES } from './sync/types';

export async function seedIfEmpty() {
  await db.transaction('rw', SYNC_TABLES.map(t => db.table(t)), async () => {
    if (await db.foods.count() > 0) return;
    const seed = seedTables();
    for (const t of SYNC_TABLES) await db.table(t).bulkPut(seed[t]);
  });
}
