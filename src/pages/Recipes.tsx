import { T, foodName } from '../i18n.ts'
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Trash2, ChevronLeft, Pencil, ClipboardPaste } from 'lucide-react'
import { db } from '../db'
import { signal } from '../guide'
import { useUnsaved } from '../update'
import { newId } from '../sync/identity'
import { normalize, round } from '../utils'
import { parseRecipe, type PastedRecipe } from '../recipeImport'
import FoodSearch from '../components/FoodSearch'
import PasteRecipe from '../components/PasteRecipe'
import { ConfirmDialog } from '../components/ConfirmDialog'
import type { Recipe, RecipeIngredient } from '../types'

type View = 'list' | 'create'
type PortionMode = 'servings' | 'weight'

interface DraftIngredient extends RecipeIngredient {
  baseUnit: number
  portionLabel?: string
}

export default function Recipes() {
  const [view, setView] = useState<View>('list')
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null)
  const [deletingRecipe, setDeletingRecipe] = useState<Recipe | null>(null)
  const [recipeName, setRecipeName] = useState('')
  const [ingredients, setIngredients] = useState<DraftIngredient[]>([])
  const [portionMode, setPortionMode] = useState<PortionMode>('servings')
  const [servings, setServings] = useState('1')
  const [totalWeight, setTotalWeight] = useState('')
  const [addingIngredient, setAddingIngredient] = useState(false)
  const [pasted, setPasted] = useState(false)
  const [pastingByHand, setPastingByHand] = useState(false)
  const [twin, setTwin] = useState<Recipe | null>(null)

  useEffect(() => signal(view === 'create' ? 'recipe-open' : 'recipe-closed'), [view])

  const recipes = useLiveQuery(() => db.recipes.orderBy('name').toArray(), [])

  const totals = ingredients.reduce(
    (acc, ing) => ({
      calories: acc.calories + ing.calories,
      proteins: acc.proteins + ing.proteins,
      carbs: acc.carbs + ing.carbs,
      fats: acc.fats + ing.fats,
    }),
    { calories: 0, proteins: 0, carbs: 0, fats: 0 }
  )

  useUnsaved(view === 'create')

  function startCreate() {
    setPasted(false)
    setEditingRecipe(null)
    setRecipeName('')
    setIngredients([])
    setPortionMode('servings')
    setServings('1')
    setTotalWeight('')
    setView('create')
  }

  /** Fills in the form, so that the recipe is checked before it is saved. */
  function startPasted(recipe: PastedRecipe) {
    startCreate()
    setPasted(true)
    setPastingByHand(false)
    setRecipeName(recipe.name)
    setServings(String(recipe.servings))
    setIngredients(recipe.ingredients.map(ing => ({ ...ing, baseUnit: 100 })))
  }

  async function paste() {
    let recipe = null
    try { recipe = parseRecipe(await navigator.clipboard.readText()) } catch { /* Refused by the phone: paste by hand. */ }
    if (recipe) startPasted(recipe)
    else setPastingByHand(true)
  }

  function startEdit(recipe: Recipe) {
    setPasted(false)
    setEditingRecipe(recipe)
    setRecipeName(foodName(recipe.name))
    const isServings = recipe.servings !== undefined && !recipe.totalWeight
    setPortionMode(isServings ? 'servings' : 'weight')
    setServings(String(recipe.servings ?? 1))
    setTotalWeight(String(recipe.totalWeight ?? ''))
    setIngredients(recipe.ingredients.map(ing => ({
      name: ing.name,
      quantity: ing.quantity,
      baseUnit: 100,
      proteins: ing.proteins,
      fats: ing.fats,
      carbs: ing.carbs,
      calories: ing.calories,
    })))
    setView('create')
  }

  function resetCreate() {
    setEditingRecipe(null)
    setRecipeName('')
    setIngredients([])
    setPortionMode('servings')
    setServings('1')
    setTotalWeight('')
    setView('list')
  }

  function handleAddIngredient(data: {
    foodName: string
    quantity: number
    baseUnit: number
    portionLabel?: string
    proteins: number
    fats: number
    carbs: number
    calories: number
  }) {
    setIngredients(prev => [...prev, {
      name: data.foodName,
      quantity: data.quantity,
      baseUnit: data.baseUnit,
      portionLabel: data.portionLabel,
      proteins: data.proteins,
      fats: data.fats,
      carbs: data.carbs,
      calories: data.calories,
    }])
    setAddingIngredient(false)
  }

  function handleSave() {
    // A recipe pasted again would otherwise be there twice, and the search could not tell them apart.
    const name = normalize(recipeName.trim())
    const same = pasted && recipes?.find(r => normalize(r.name) === name || normalize(foodName(r.name)) === name)
    if (same) setTwin(same)
    else save(editingRecipe)
  }

  async function save(replaced: Recipe | null) {
    setTwin(null)
    const typed = recipeName.trim()
    // A name left as it was displayed keeps its stored form.
    const name = editingRecipe && typed === foodName(editingRecipe.name) ? editingRecipe.name : typed
    if (!name || ingredients.length === 0) return

    const isServings = portionMode === 'servings'
    const n = isServings ? (parseFloat(servings) || 1) : null
    const w = !isServings ? (parseFloat(totalWeight) || 100) : null

    const perUnit = isServings
      ? {
          calories: round(totals.calories / n!),
          proteins: round(totals.proteins / n!),
          carbs: round(totals.carbs / n!),
          fats: round(totals.fats / n!),
        }
      : {
          calories: round(totals.calories * 100 / w!),
          proteins: round(totals.proteins * 100 / w!),
          carbs: round(totals.carbs * 100 / w!),
          fats: round(totals.fats * 100 / w!),
        }

    const recipeIngredients: RecipeIngredient[] = ingredients.map(ing => ({
      name: ing.name,
      quantity: ing.quantity,
      proteins: ing.proteins,
      fats: ing.fats,
      carbs: ing.carbs,
      calories: ing.calories,
    }))

    const recipeData = {
      name,
      servings: isServings ? n! : undefined,
      totalWeight: !isServings ? w! : undefined,
      ingredients: recipeIngredients,
      per100g: perUnit,
    }

    const foodData = {
      name,
      unit: isServings ? 1 : 100,
      portionLabel: isServings ? T('part') : undefined,
      calories: perUnit.calories,
      proteins: perUnit.proteins,
      carbs: perUnit.carbs,
      fats: perUnit.fats,
      category: 'recipe' as const,
    }

    await db.transaction('rw', db.recipes, db.foods, async () => {
      if (replaced?.id) {
        await db.recipes.update(replaced.id, recipeData)
        const food = await db.foods.where('name').equals(replaced.name).and(f => f.category === 'recipe').first()
        if (food?.id) {
          await db.foods.update(food.id, foodData)
        } else {
          await db.foods.add({ id: newId(), ...foodData })
        }
      } else {
        await db.recipes.add(recipeData)
        await db.foods.add({ id: newId(), ...foodData })
      }
    })

    signal('recipe-saved')
    resetCreate()
  }

  async function confirmDelete(recipe: Recipe) {
    if (recipe.id) await db.recipes.delete(recipe.id)
    const food = await db.foods.where('name').equals(recipe.name).and(f => f.category === 'recipe').first()
    if (food?.id) await db.foods.delete(food.id)
    setDeletingRecipe(null)
  }

  if (view === 'create') {
    return (
      <div className="flex flex-col min-h-dvh bg-page">
        <div className="bg-card border-b border-gray-100 px-4 py-3 flex items-center gap-3 shrink-0">
          <button
            onClick={resetCreate}
            className="p-2 -ml-2 text-gray-400 active:bg-gray-100 rounded-xl"
          >
            <ChevronLeft size={22} />
          </button>
          <h1 className="flex-1 text-base font-semibold text-gray-800">
            {editingRecipe ? T('Modifier la recette') : T('Nouvelle recette')}
          </h1>
          <button
            data-guide="recipe-save"
            onClick={handleSave}
            disabled={!recipeName.trim() || ingredients.length === 0}
            className="bg-accent text-on-accent text-sm font-semibold px-4 py-2 rounded-xl disabled:opacity-40"
          >{T('Enregistrer')}</button>
        </div>

        <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 space-y-4 pb-8">
          <div className="card p-4">
            <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider block mb-2">{T('Nom de la recette')}</label>
            <input
              autoFocus={!pasted}
              type="text"
              placeholder={T('Ex : Poulet rôti aux légumes')}
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-base outline-none focus:border-green-400 transition-colors"
              value={recipeName}
              onChange={e => setRecipeName(e.target.value)}
            />
          </div>

          <div className="bg-card rounded-2xl shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-50">
              <span className="font-semibold text-gray-700">{T('Ingrédients')}</span>
              {ingredients.length > 0 && (
                <span className="text-sm text-gray-400">{ingredients.length}</span>
              )}
            </div>

            {ingredients.map((ing, i) => (
              <div key={i} className="flex items-center px-4 py-3 border-b border-gray-50 last:border-0 gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-800 truncate">{foodName(ing.name)}</p>
                  <p className="text-xs text-gray-400">{T('{0}{1} · {2} kcal · P:{3}g G:{4}g L:{5}g', ing.quantity, ing.portionLabel ? ` ${T(ing.portionLabel)}` : (ing.baseUnit === 1 ? T('u') : 'g'), Math.round(ing.calories), ing.proteins, ing.carbs, ing.fats)}</p>
                </div>
                <button
                  onClick={() => setIngredients(prev => prev.filter((_, j) => j !== i))}
                  className="p-2 text-gray-300 hover:text-red-400 rounded-xl"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}

            <button
              data-guide="ingredient"
              onClick={() => setAddingIngredient(true)}
              className="w-full flex items-center gap-2 px-4 py-3 text-sm text-green-600 hover:bg-green-50 transition-colors"
            >
              <Plus size={16} />
              {T('Ajouter un ingrédient')}
            </button>
          </div>

          {ingredients.length > 0 && (
            <div className="card p-4 space-y-4">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{T('Totaux recette')}</p>
              <div className="bg-green-50 rounded-2xl p-4 grid grid-cols-4 gap-1 text-center">
                {[
                  { val: Math.round(totals.calories), label: T('kcal') },
                  { val: round(totals.proteins), label: T('prot.') },
                  { val: round(totals.carbs), label: T('gluc.') },
                  { val: round(totals.fats), label: T('lip.') },
                ].map(({ val, label }) => (
                  <div key={label}>
                    <p className="text-base font-bold text-gray-800">{val}</p>
                    <p className="text-[11px] text-gray-400">{label}</p>
                  </div>
                ))}
              </div>

              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">{T('Découpage')}</p>
                <div className="flex rounded-xl border border-gray-200 overflow-hidden mb-3">
                  <button
                    type="button"
                    onClick={() => setPortionMode('servings')}
                    className={`flex-1 py-3 text-sm font-medium transition-colors ${portionMode === 'servings' ? 'bg-accent text-on-accent' : 'text-gray-600 active:bg-gray-50'}`}
                  >{T('Nombre de parts')}</button>
                  <button
                    type="button"
                    onClick={() => setPortionMode('weight')}
                    className={`flex-1 py-3 text-sm font-medium transition-colors ${portionMode === 'weight' ? 'bg-accent text-on-accent' : 'text-gray-600 active:bg-gray-50'}`}
                  >{T('Poids total (g)')}</button>
                </div>

                {portionMode === 'servings' && (
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      inputMode="decimal"
                      min="1"
                      className="w-24 border border-gray-200 rounded-xl px-3 py-3 text-base text-center"
                      value={servings}
                      onChange={e => setServings(e.target.value)}
                    />
                    <div>
                      <p className="text-sm text-gray-700 font-medium">{T('parts')}</p>
                      {parseFloat(servings) > 0 && (
                        <p className="text-xs text-gray-400">{T('{0} kcal · P:{1}g', round(totals.calories / parseFloat(servings)), round(totals.proteins / parseFloat(servings)))}</p>
                      )}
                    </div>
                  </div>
                )}

                {portionMode === 'weight' && (
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder={T('ex : {0}', 600)}
                      className="w-24 border border-gray-200 rounded-xl px-3 py-3 text-base text-center"
                      value={totalWeight}
                      onChange={e => setTotalWeight(e.target.value)}
                    />
                    <div>
                      <p className="text-sm text-gray-700 font-medium">{T('g au total')}</p>
                      {parseFloat(totalWeight) > 0 && (
                        <p className="text-xs text-gray-400">
                          {T('{0} kcal/100g · P:{1}g', round(totals.calories * 100 / parseFloat(totalWeight)), round(totals.proteins * 100 / parseFloat(totalWeight)))}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {addingIngredient && (
          <FoodSearch
            onAdd={handleAddIngredient}
            onClose={() => setAddingIngredient(false)}
          />
        )}

        <ConfirmDialog
          open={twin !== null}
          title={twin ? T('« {0} » existe déjà', foodName(twin.name)) : ''}
          message={T('Pour garder les deux, annule et change le nom.')}
          confirmLabel={T('Remplacer')}
          onConfirm={() => save(twin)}
          onCancel={() => setTwin(null)}
        />
      </div>
    )
  }

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between pt-2">
        <h1 className="page-title">{T('Recettes')}</h1>
        <button
          data-guide="recipe"
          onClick={startCreate}
          className="flex items-center gap-2 bg-accent text-on-accent text-sm font-semibold px-4 py-2.5 rounded-2xl"
        >
          <Plus size={16} />
          {T('Nouvelle')}
        </button>
      </div>

      <button onClick={paste} className="btn-secondary w-full flex items-center justify-center gap-2">
        <ClipboardPaste size={17} />
        {T('Coller une recette')}
      </button>

      {(!recipes || recipes.length === 0) && (
        <div className="text-center py-16 text-gray-400">
          <p className="text-4xl mb-2">👨‍🍳</p>
          <p>{T('Aucune recette pour l\'instant.')}</p>
          <p className="text-sm">{T('Crée ta première recette personnelle.')}</p>
        </div>
      )}

      <div className="space-y-2">
        {(recipes ?? []).map(recipe => {
          const isServings = recipe.servings !== undefined && !recipe.totalWeight
          return (
            <div key={recipe.id} className="card p-4">
              <div className="flex items-start gap-2 mb-1">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-800 truncate">{foodName(recipe.name)}</p>
                  <p className="text-sm text-gray-400">
                    {isServings
                      ? recipe.servings! > 1 ? T('{0} parts · {1} kcal/part', recipe.servings, recipe.per100g.calories) : T('1 part · {0} kcal/part', recipe.per100g.calories)
                      : [recipe.totalWeight && `${recipe.totalWeight}g`, recipe.per100g.calories !== undefined && `${recipe.per100g.calories} kcal/100g`].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <button
                  onClick={() => startEdit(recipe)}
                  className="p-2 text-gray-300 hover:text-blue-400 rounded-xl shrink-0"
                >
                  <Pencil size={15} />
                </button>
                <button
                  onClick={() => setDeletingRecipe(recipe)}
                  className="p-2 text-gray-300 hover:text-red-400 rounded-xl shrink-0"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <div className="flex gap-3 text-xs text-gray-500">
                <span>{T('P')}: <span className="font-medium text-gray-700">{recipe.per100g.proteins}g</span></span>
                <span>{T('G')}: <span className="font-medium text-gray-700">{recipe.per100g.carbs}g</span></span>
                <span>{T('L')}: <span className="font-medium text-gray-700">{recipe.per100g.fats}g</span></span>
                <span className="text-gray-300">{isServings ? T('par part') : '/100g'}</span>
              </div>
              {recipe.ingredients.length > 0 && (
                <p className="text-xs text-gray-300 mt-1.5 truncate">
                  {recipe.ingredients.map(i => foodName(i.name)).join(', ')}
                </p>
              )}
            </div>
          )
        })}
      </div>

      {/* In a div: the spacing between the blocks of the page would undo the centering of the window. */}
      {pastingByHand && <div><PasteRecipe onRecipe={startPasted} onClose={() => setPastingByHand(false)} /></div>}

      <ConfirmDialog
        open={deletingRecipe !== null}
        title={deletingRecipe ? T('Supprimer la recette « {0} » ?', foodName(deletingRecipe.name)) : ''}
        confirmLabel={T('Supprimer')}
        danger
        onConfirm={() => deletingRecipe && confirmDelete(deletingRecipe)}
        onCancel={() => setDeletingRecipe(null)}
      />
    </div>
  )
}
