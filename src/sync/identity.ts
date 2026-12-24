import seedData from '../data/seed.json' with { type: 'json' }
import { canonical } from './merge.ts'
import { SYNC_TABLES, emptyPer, type SyncRow, type Tables } from './types.ts'

function hash(s: string): number {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return 4294967296 * (2097151 & b) + (a >>> 0)
}

let last = 0
/** Unique across devices, and increasing so that rows keep their insertion order. */
export function newId(): number {
  last = Math.max(last + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000))
  return last
}

type Row = SyncRow & Record<string, unknown>

/** Same old row gives the same id on every device, so devices that shared a backup do not duplicate. */
function dayId(date: unknown, order: number, text: string): number {
  const day = Date.parse(String(date)) || 0
  return day * 1000 + (order % 800000) * 100000 + (hash(text) % 100000)
}

/** Replaces the auto-incremented ids of older versions, which clash between devices. */
export function rekey(old: Partial<Record<keyof Tables, unknown[]>>): Tables {
  const rows = (t: keyof Tables) => (old[t] ?? []) as Row[]
  const recipeIds = new Map<unknown, number>()
  const recipes = rows('recipes').map(r => {
    const id = hash(`${r.id}|${r.name}`) % 1e15
    recipeIds.set(r.id, id)
    return { ...r, id }
  })
  return {
    foods: rows('foods').map(r => ({ ...r })),
    recipes,
    mealEntries: rows('mealEntries').map(r => ({
      ...r,
      id: dayId(r.date, r.id, `${r.meal}|${r.foodName}`),
      ...(r.recipeId !== undefined && { recipeId: recipeIds.get(r.recipeId) }),
    })),
    history: rows('history').map(r => ({ ...r, id: dayId(r.date, 0, 'history') })),
    weightEntries: rows('weightEntries').map(r => ({ ...r, id: dayId(r.date, r.id, String(r.weight)) })),
    profile: rows('profile').map(r => ({ ...r, id: 1 })),
  }
}

export function seedTables(): Tables {
  const numbered = <T extends object>(rows: T[]) => rows.map((r, i) => ({ ...r, id: i + 1 }))
  const tables = rekey({
    foods: seedData.foods,
    recipes: numbered(seedData.recipes),
    profile: [{
      id: 1,
      birthDate: seedData.profile.birthDate,
      gender: 'male',
      currentWeight: seedData.profile.weight,
      height: seedData.profile.height,
      activityLevel: seedData.profile.activityLevel,
      targetWeight: seedData.profile.targetWeight,
      goals: seedData.profile.goals,
    }],
  })
  for (const t of SYNC_TABLES) tables[t] = tables[t].map(r => ({ ...r, updatedAt: 0 }))
  return tables
}

/** Fingerprints of the example recipes shipped until 2.12.2: totals given as values per 100 g, and wrong ingredients. */
const WRONG_RECIPES = new Map([
  [2925500050890110, 'Poireaux carottes'],
  [7429548390889401, 'Salade endives tomates concombres'],
  [1934018883867462, 'Courgettes brocolis'],
  [7573111034305991, 'Poulet coco'],
  [174398184120758, 'Tarte aux poireaux'],
  [706283878038705, 'Hamburger maison'],
  [4928515100026164, 'Gratin chou-fleur'],
])

/** The corrected version of the example recipes that nobody edited. Any other recipe is left out. */
export function repairedRecipes(recipes: SyncRow[]): SyncRow[] {
  return recipes.flatMap(r => {
    const name = WRONG_RECIPES.get(hash(canonical({ ...r, id: undefined, updatedAt: undefined })))
    const right = seedData.recipes.find(s => s.name === name)
    // Stamp 0 stays local, as every device repairs its own copy. Otherwise the repair must win over the copy in Google Drive.
    return right ? [{ ...right, id: r.id, updatedAt: r.updatedAt ? r.updatedAt + 1 : 0 }] : []
  })
}

/** Rows of a backup file, whatever the version that wrote it. */
export function fromBackup(data: { version?: number } & Partial<Record<keyof Tables, unknown[]>>): Tables {
  const lists = emptyPer<SyncRow[]>(() => [])
  for (const t of SYNC_TABLES) if (Array.isArray(data[t])) lists[t] = data[t] as SyncRow[]
  // Before version 3, ids clash between devices and edits carry no date.
  return (data.version ?? 0) >= 3 ? lists : stampLegacy(rekey(lists))
}

/** Rows still identical to the seed get stamp 0, so real data from another device wins over them. */
export function stampLegacy(tables: Tables): Tables {
  const seed = seedTables()
  const out = emptyPer<SyncRow[]>(() => [])
  for (const t of SYNC_TABLES) {
    const known = new Map(seed[t].map(r => [r.id, canonical(r)]))
    out[t] = tables[t].map(r => ({
      ...r,
      updatedAt: known.get(r.id) === canonical({ ...r, updatedAt: 0 }) ? 0 : 1,
    }))
  }
  return out
}
