import test from 'node:test'
import assert from 'node:assert/strict'
import { detectDeletions, forUpload, mergeSnapshots, parseSnapshot } from '../src/sync/merge.ts'
import { fromBackup, newId, rekey, repairedRecipes, seedTables, stampLegacy } from '../src/sync/identity.ts'
import { emptyPer } from '../src/sync/types.ts'

const snap = (meals = [], deleted = {}) => ({
  app: 'manger', version: 1,
  tables: { ...emptyPer(() => []), mealEntries: meals },
  deleted: { ...emptyPer(() => ({})), mealEntries: deleted },
})
const ids = s => s.tables.mealEntries.map(r => r.id)

test('entries added on two devices are both kept', () => {
  assert.deepEqual(ids(mergeSnapshots(snap([{ id: 1, updatedAt: 5 }]), snap([{ id: 2, updatedAt: 5 }]))), [1, 2])
})
test('the most recent edit wins, in both directions', () => {
  const a = snap([{ id: 1, updatedAt: 9, q: 'new' }]), b = snap([{ id: 1, updatedAt: 5, q: 'old' }])
  assert.equal(mergeSnapshots(a, b).tables.mealEntries[0].q, 'new')
  assert.equal(mergeSnapshots(b, a).tables.mealEntries[0].q, 'new')
})
test('a deletion spreads, but a later edit or undo survives it', () => {
  assert.deepEqual(ids(mergeSnapshots(snap([], { 1: 8 }), snap([{ id: 1, updatedAt: 5 }]))), [])
  const kept = mergeSnapshots(snap([], { 1: 8 }), snap([{ id: 1, updatedAt: 9 }]))
  assert.deepEqual(ids(kept), [1])
  assert.deepEqual(kept.deleted.mealEntries, {})
})
test('a row missing from Drive without a deletion mark is never dropped', () => {
  assert.deepEqual(ids(mergeSnapshots(snap([{ id: 1, updatedAt: 5 }]), snap())), [1])
})
test('only rows known before count as deleted', () => {
  const d = detectDeletions(snap([{ id: 1 }]).tables, { mealEntries: [1, 2] }, snap().deleted, 50)
  assert.deepEqual(d.mealEntries, { 2: 50 })
})
test('merging is stable and gives the same result on both devices', () => {
  const a = snap([{ id: 1, updatedAt: 5 }, { id: 3, updatedAt: 2 }], { 2: 7 })
  const b = snap([{ id: 2, updatedAt: 6 }, { id: 3, updatedAt: 4 }])
  const m = mergeSnapshots(a, b)
  assert.deepEqual(m, mergeSnapshots(b, a))
  assert.deepEqual(m, mergeSnapshots(m, b))
})
test('old rows get the same id on every device and keep their order', () => {
  const old = { mealEntries: [
    { id: 4, date: '2026-06-11', meal: 'lunch', foodName: 'Riz' },
    { id: 5, date: '2026-06-11', meal: 'lunch', foodName: 'Riz' },
  ] }
  const [a, b] = [rekey(old), rekey(structuredClone(old))]
  assert.deepEqual(a, b)
  assert.ok(a.mealEntries[0].id < a.mealEntries[1].id && Number.isSafeInteger(a.mealEntries[1].id))
})
test('untouched seed rows stay out of the file and never beat real data', () => {
  const seed = seedTables()
  const strip = rows => rows.map(({ updatedAt: _u, ...r }) => r)
  const legacy = stampLegacy({ ...seed, foods: strip(seed.foods), profile: [{ ...strip(seed.profile)[0], currentWeight: 80 }] })
  assert.ok(legacy.foods.every(r => r.updatedAt === 0))
  assert.equal(legacy.profile[0].updatedAt, 1)
  const up = forUpload({ ...snap(), tables: legacy })
  assert.equal(up.tables.foods.length, 0)
  const fresh = mergeSnapshots({ ...snap(), tables: seed }, up)
  assert.equal(fresh.tables.profile[0].currentWeight, 80)
  assert.equal(fresh.tables.foods.length, seed.foods.length)
  for (const t of Object.keys(seed)) assert.equal(new Set(seed[t].map(r => r.id)).size, seed[t].length, t)
})
test('new ids are unique and increasing', () => {
  const a = Array.from({ length: 5000 }, newId)
  assert.ok(a.every((v, i) => Number.isSafeInteger(v) && (i === 0 || v > a[i - 1])))
})
test('an unreadable or foreign file is refused', () => {
  for (const t of ['', '{}', '{"app":"manger","version":2,"tables":{},"deleted":{}}', '{"app":"manger","version":1,"tables":{},"deleted":{}}']) {
    assert.throws(() => parseSnapshot(t))
  }
})

test('an old backup completes the data without undoing newer edits or deletions', () => {
  const meal = (id, foodName) => ({ id, date: '2026-05-25', meal: 'lunch', foodName })
  const old = fromBackup({ version: 2, mealEntries: [meal(1, 'A'), meal(2, 'B'), meal(3, 'C')] })
  const [a, b, c] = old.mealEntries
  const mine = snap([{ ...a, foodName: 'A edited', updatedAt: 50 }, { id: 9, updatedAt: 60 }], { [b.id]: 70 })
  const backup = { ...snap(), tables: old }
  const once = mergeSnapshots(mine, backup)
  assert.deepEqual(new Set(ids(once)), new Set([a.id, c.id, 9]))
  assert.equal(once.tables.mealEntries.find(r => r.id === a.id).foodName, 'A edited')
  assert.deepEqual(mergeSnapshots(once, backup), once)
})

test('the example recipes add up, and only untouched ones are repaired', () => {
  const recipes = seedTables().recipes
  for (const r of recipes) {
    if (!r.ingredients.length) continue
    for (const k of ['calories', 'proteins', 'carbs', 'fats']) {
      const total = r.ingredients.reduce((sum, i) => sum + i[k], 0)
      assert.ok(Math.abs(total * (r.totalWeight ? 100 / r.totalWeight : 1 / r.servings) - r.per100g[k]) < 0.06, `${r.name} ${k}`)
    }
  }
  assert.ok(recipes.every(r => r.per100g.calories > 0 && r.per100g.calories < 700))
  assert.deepEqual(repairedRecipes(recipes), [])

  const old = {
    id: 42, name: 'Hamburger maison', per100g: { proteins: 31.217, fats: 41.793, carbs: 30.879, calories: 624.521 },
    ingredients: [
      ['Pain hamburger', 1.0, 4.9, 2.8, 23.1, 137.2],
      ['Tomate', 50.0, 0.4, 0.15, 1.75, 9.95],
      ['Fromage hamburger', 2.0, 6.4, 7.6, 2.2, 102.8],
      ['Sauce bourguignonne', 36.0, 0.468, 16.236, 3.168, 160.668],
      ['Steak haché 15%', 100.0, 19.0, 15.0, 0.5, 213.0],
      ['Cornichon', 7.0, 0.049, 0.007, 0.161, 0.903],
    ].map(([name, quantity, proteins, fats, carbs, calories]) => ({ name, quantity, proteins, fats, carbs, calories })),
  }
  const [local] = repairedRecipes([{ ...old, updatedAt: 0 }])
  assert.equal(local.servings, 1)
  assert.equal(local.id, 42)
  assert.equal(local.updatedAt, 0)
  assert.equal(repairedRecipes([{ ...old, updatedAt: 7 }])[0].updatedAt, 8)
  assert.deepEqual(repairedRecipes([{ ...old, name: 'Mon hamburger', updatedAt: 9 }]), [])
  assert.deepEqual(repairedRecipes([{ ...old, servings: 2, updatedAt: 9 }]), [])
})
