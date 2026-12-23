import { normalize } from './utils.ts'
import type { Food, MealEntry, OffProduct, Recipe } from './types.ts'

/** Anything that can be added to a meal, wherever it comes from. Nutrition is given for `unit`. */
export interface Candidate {
  name: string
  unit: number
  portionLabel?: string
  calories: number
  proteins: number
  carbs: number
  fats: number
  /** Suggested quantity: the last one used, otherwise one unit or 100 g. */
  quantity: number
  foodId?: number
  recipeId?: number
  /** Not in the personal index yet; saved there when added. */
  isNew?: boolean
  /** Number of scans in Open Food Facts, or a boost for foods already eaten. */
  popularity?: number
}

// ── Conversions ───────────────────────────────────────────

export function fromEntry(e: MealEntry): Candidate {
  const k = e.baseUnit / e.quantity
  return {
    name: e.foodName, unit: e.baseUnit, portionLabel: e.portionLabel, quantity: e.quantity,
    foodId: e.foodId as number | undefined, recipeId: e.recipeId,
    calories: e.calories * k, proteins: e.proteins * k, carbs: e.carbs * k, fats: e.fats * k,
  }
}

export function fromFood(f: Food): Candidate {
  const { name, unit, portionLabel, calories, proteins, carbs, fats } = f
  return { name, unit, portionLabel, calories, proteins, carbs, fats, quantity: unit, foodId: f.id }
}

export function fromRecipe(r: Recipe): Candidate {
  const unit = r.servings !== undefined && !r.totalWeight ? 1 : 100
  return { name: r.name, unit, ...r.per100g, quantity: unit, recipeId: r.id }
}

export function fromOff(p: Omit<OffProduct, 'id' | 'nameLower'>, popularity = 0): Candidate {
  const brand = p.brands?.split(',')[0].trim().split(/[\s-]+/).map(capitalize).join(' ')
  const raw = p.name.replace(/\s+/g, ' ').trim()
  const name = capitalize(raw === raw.toUpperCase() ? raw.toLowerCase() : raw)
  const known = !brand || words(brand).every(w => words(name).includes(w))
  return {
    name: known ? name : `${name} (${brand})`,
    unit: 100, quantity: 100, isNew: true, popularity,
    calories: p.calories, proteins: p.proteins, carbs: p.carbs, fats: p.fats,
  }
}

// ── Matching ──────────────────────────────────────────────

export const words = (s: string) => normalize(s).split(/[^a-z0-9%]+/).filter(Boolean)
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const singular = (w: string) => (w.length > 3 ? w.replace(/[sx]$/, '') : w)

/** True when the words differ by one typo at most (letter added, missing, changed or swapped). */
export function nearlyEqual(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const x = a.slice(i), y = b.slice(i)
  return x === y || x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1)
    || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
}

/** How well a name answers the query; 0 when a word of the query is missing. */
export function score(name: string, query: string[], typos = false): number {
  const tokens = words(name)
  let total = 0
  for (const [i, raw] of query.entries()) {
    const q = singular(raw)
    let at = tokens.findIndex(t => singular(t) === q)
    if (at >= 0) total += 2
    else {
      at = tokens.findIndex(t => t.startsWith(q))
      if (at < 0 && typos && q.length > 3) at = tokens.findIndex(t => nearlyEqual(q, singular(t)) || nearlyEqual(q, t.slice(0, q.length)))
      if (at < 0) return 0
      total += 1
    }
    if (i === 0 && at === 0) total += 3
  }
  return total + 3 * Math.min(1, query.length / tokens.length)
}

/** Name without brand, pack size or word order: "Nutella 750g (Ferrero)" and "nutella" are the same. */
export const nameKey = (c: Candidate) => words(c.name.replace(/\([^)]*\)$/, ''))
  .filter(w => !/^(x?\d+x?|\d*x?\d+(g|gr|kg|cl|ml|l))$/.test(w)).map(singular).sort().join(' ')
const sameCalories = (a: Candidate, b: Candidate) =>
  a.unit === b.unit && Math.abs(a.calories - b.calories) <= Math.max(3, 0.04 * a.calories)

/** Best answers first. The same product, or one with the same name and nearly the same calories, is shown once. */
export function rank(list: Candidate[], query: string, typos = false, except: Candidate[] = []): Candidate[] {
  const q = words(query)
  if (!q.length) return []
  const seen = new Map<string, Candidate[]>()
  const isNewName = (c: Candidate) => {
    const same = seen.get(nameKey(c)) ?? []
    if (same.some(o => sameCalories(o, c))) return false
    seen.set(nameKey(c), [...same, c])
    return true
  }
  except.forEach(isNewName)
  return list
    .map(c => ({ c, s: score(c.name, q, typos) }))
    .filter(x => x.s > 0)
    .sort((a, b) => (b.s + fame(b.c)) - (a.s + fame(a.c)))
    .map(x => x.c)
    .filter(isNewName)
}
const fame = (c: Candidate) => 1.5 * Math.log10(1 + (c.popularity ?? 0))

// ── Built-in product base ─────────────────────────────────

/** Products of Open Food Facts shipped with the app, most scanned first. See scripts/build-products.mjs. */
export interface ProductBase { date: string; products: Candidate[]; texts: string[] }

const searchable = (name: string) => ` ${words(name).join(' ')}`

/** One product per line after the date: name, kcal, proteins, carbs, fats and scans, separated by tabs. */
export function parseBase(file: string): ProductBase {
  const [date, ...lines] = file.trim().split('\n')
  const products = lines.map(line => {
    const [name, calories, proteins, carbs, fats, popularity] = line.split('\t')
    return {
      name, unit: 100, quantity: 100, isNew: true,
      calories: +calories, proteins: +proteins, carbs: +carbs, fats: +fats, popularity: +popularity,
    }
  })
  return { date, products, texts: products.map(p => searchable(p.name)) }
}

// A single letter matches thousands of products: only the most scanned ones are worth sorting.
const MAX_SORTED = 1500

export function searchBase(base: ProductBase, query: string, typos: boolean, except: Candidate[], limit: number): Candidate[] {
  const q = words(query).map(w => ` ${singular(w)}`)
  if (!q.length) return []
  const found: Candidate[] = []
  for (let i = 0; i < base.texts.length && found.length < MAX_SORTED; i++) {
    const text = base.texts[i]
    const hit = typos ? score(text, words(query), true) > 0 : q.every(w => text.includes(w))
    if (hit) found.push(base.products[i])
  }
  return rank(found, query, typos, except).slice(0, limit)
}
