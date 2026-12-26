import test from 'node:test'
import assert from 'node:assert/strict'
import { parseRecipe } from '../src/recipeImport.ts'

/** What the Recettes app copies. */
const copied = (more = {}) => JSON.stringify({
  app: 'recettes', type: 'recette', version: 1, name: ' Tarte au citron ', servings: 6,
  ingredients: [
    { name: 'sucre', quantity: 200, calories: 800, proteins: 0, carbs: 200, fats: 0 },
    { name: 'œufs', quantity: 275, calories: 390.46, proteins: 34, carbs: 2, fats: 27 },
  ],
  ...more,
})
const one = more => copied({ ingredients: [{ name: 'sucre', quantity: 200, calories: 800, proteins: 0, carbs: 200, fats: 0, ...more }] })

test('reads the name, the servings and the ingredients', () => {
  assert.deepEqual(parseRecipe(`\n${copied()}\n`), {
    name: 'Tarte au citron', servings: 6,
    ingredients: [
      { name: 'sucre', quantity: 200, calories: 800, proteins: 0, carbs: 200, fats: 0 },
      { name: 'œufs', quantity: 275, calories: 390.5, proteins: 34, carbs: 2, fats: 27 },
    ],
  })
})

test('anything else is refused', () => {
  const wrong = [
    '', 'bonjour', '12', 'null', '[]', '{}', copied().slice(0, 80),
    copied({ app: 'autre' }), copied({ type: 'menu' }), copied({ version: 2 }), copied({ name: ' ' }), copied({ name: 3 }),
    copied({ servings: 0 }), copied({ servings: -1 }), copied({ servings: '6' }), copied({ servings: null }),
    copied({ ingredients: [] }), copied({ ingredients: 'sucre' }), copied({ ingredients: [null] }),
    one({ calories: -1 }), one({ quantity: '200' }), one({ fats: null }), one({ proteins: undefined }), one({ name: '' }),
  ]
  for (const text of wrong) assert.equal(parseRecipe(text), null, text)
})
