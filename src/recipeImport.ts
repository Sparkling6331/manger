import type { RecipeIngredient } from './types.ts'
import { round } from './utils.ts'

export interface PastedRecipe { name: string; servings: number; ingredients: RecipeIngredient[] }

const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const asName = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** The recipe copied by « Copier pour Manger » in the Recettes app: values are totals for the quantity. Anything else gives null. */
export function parseRecipe(text: string): PastedRecipe | null {
  let data
  try { data = JSON.parse(text) } catch { return null }
  if (data?.app !== 'recettes' || data.type !== 'recette' || data.version !== 1) return null
  const name = asName(data.name)
  if (!name || !isAmount(data.servings) || data.servings === 0) return null
  if (!Array.isArray(data.ingredients) || !data.ingredients.length) return null

  const ingredients: RecipeIngredient[] = []
  for (const i of data.ingredients) {
    const values = [i?.quantity, i?.calories, i?.proteins, i?.carbs, i?.fats]
    if (!asName(i?.name) || !values.every(isAmount)) return null
    const [quantity, calories, proteins, carbs, fats] = values.map(v => round(v))
    ingredients.push({ name: asName(i.name), quantity, calories, proteins, carbs, fats })
  }
  return { name, servings: data.servings, ingredients }
}
