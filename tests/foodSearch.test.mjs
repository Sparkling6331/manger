import test from 'node:test'
import assert from 'node:assert/strict'
import { fromOff, parseBase, rank, score, searchBase } from '../src/foodSearch.ts'

const food = (name, calories = 100, more = {}) => ({ name, unit: 100, quantity: 100, calories, proteins: 0, carbs: 0, fats: 0, ...more })
const names = list => list.map(c => c.name)

test('accents, plurals and word order do not matter', () => {
  const list = [food('Pâtes complètes'), food('Œuf dur'), food('Chorizo')]
  assert.deepEqual(names(rank(list, 'completes pate')), ['Pâtes complètes'])
  assert.deepEqual(names(rank(list, 'oeufs')), ['Œuf dur'])
  assert.deepEqual(names(rank(list, 'riz')), [], 'only the start of a word counts')
})

test('the closest and most popular names come first', () => {
  const list = [food('Muffin banane', 400), food('Banane séchée', 300), food('Banane', 90)]
  assert.deepEqual(names(rank(list, 'banane')), ['Banane', 'Banane séchée', 'Muffin banane'])
  assert.equal(rank([food('Skyr A', 60), food('Skyr B', 80, { popularity: 1000 })], 'skyr')[0].name, 'Skyr B')
})

test('the same product is shown once, own foods win', () => {
  const list = [food('Nutella', 539), food('NUTELLA 750g (Ferrero)', 533), food('Nutella biscuits', 515)]
  assert.equal(rank(list, 'nutella').length, 2)
  assert.deepEqual(names(rank(list, 'nutella', false, [food('Nutella', 540)])), ['Nutella biscuits'])
  assert.equal(rank([food('Skyr', 57), food('Skyr', 95)], 'skyr').length, 2, 'different values stay apart')
})

test('one typo is forgiven only when asked', () => {
  assert.equal(score('Nutella', ['nutela']), 0)
  assert.ok(score('Nutella', ['nutela'], true) > 0)
  assert.ok(score('Camembert', ['camenbert'], true) > 0)
  assert.equal(score('Riz', ['ris'], true), 0)
})

test('brand is searchable and not repeated', () => {
  const p = { calories: 57, proteins: 10, carbs: 4, fats: 0 }
  assert.equal(fromOff({ ...p, name: 'SKYR NATURE', brands: 'les-2-vaches' }).name, 'Skyr nature (Les 2 Vaches)')
  assert.equal(fromOff({ ...p, name: 'Yoplait Skyr', brands: 'yoplait' }).name, 'Yoplait Skyr')
  assert.equal(rank([fromOff({ ...p, name: 'Skyr', brands: 'Yoplait' })], 'skyr yop').length, 1)
})

test('the built-in base is read and searched like own foods', () => {
  const base = parseBase('2026-12-23\nCrème fraîche (Yoplait)\t293\t2\t3\t30\t50\nNutella (Ferrero)\t539\t6\t57\t31\t900\n')
  assert.equal(base.date, '2026-12-23')
  assert.deepEqual(names(searchBase(base, 'creme', false, [], 10)), ['Crème fraîche (Yoplait)'])
  assert.deepEqual(names(searchBase(base, 'yoplait cremes', false, [], 10)), ['Crème fraîche (Yoplait)'])
  assert.deepEqual(searchBase(base, 'nutela', false, [], 10), [])
  assert.equal(searchBase(base, 'nutela', true, [], 10)[0].calories, 539)
  assert.deepEqual(searchBase(base, 'nutella', false, [food('Nutella', 540)], 10), [], 'own food already listed')
  assert.deepEqual(searchBase(base, ' %( ', false, [], 10), [])
})
