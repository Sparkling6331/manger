import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Dices, Plus, X, Check } from 'lucide-react'
import { db } from '../db'
import { T, foodName } from '../i18n.ts'
import { fromEntry, fromRecipe, type Candidate } from '../foodSearch'
import { habitKey, rankHabits } from '../habits'
import { calcNutrition, today, vibrate } from '../utils'
import { chime } from '../fx'
import { MEAL_META, type MealType } from '../types'

interface Props {
  remainingKcal: number
  remainingProteins: number
  meal: MealType
  onPick: (data: {
    foodId?: number
    recipeId?: number
    foodName: string
    quantity: number
    baseUnit: number
    portionLabel?: string
    proteins: number
    fats: number
    carbs: number
    calories: number
  }) => Promise<unknown>
  onClose: () => void
}

/** Suggests 3 personal recipes or habitual foods that fit within the day's remaining macros. */
export default function MacroIdeas({ remainingKcal, remainingProteins, meal, onPick, onClose }: Props) {
  const [seed, setSeed] = useState(0)
  const [addedKey, setAddedKey] = useState<string | null>(null)
  const past = useLiveQuery(() => db.mealEntries.toArray(), [])
  const recipes = useLiveQuery(() => db.recipes.toArray(), [])

  const pool = useMemo(() => {
    const seen = new Set<string>()
    const list: { candidate: Candidate; cal: number; prot: number; score: number }[] = []
    const candidates: Candidate[] = [
      ...(recipes ?? []).map(fromRecipe),
      ...rankHabits(past ?? [], meal, today()).map(h => fromEntry(h.last)),
    ]
    const maxCal = Math.max(120, remainingKcal + 40)
    for (const raw of candidates) {
      const c = { ...raw, name: foodName(raw.name) }
      const k = habitKey({ foodName: c.name, baseUnit: c.unit, portionLabel: c.portionLabel })
      if (seen.has(k)) continue
      seen.add(k)
      const n = calcNutrition(c, c.quantity)
      if (n.calories < 30 || n.calories > maxCal) continue
      // Score items higher when they fit well and help reach remaining protein goal
      const calFit = 1 - Math.abs(remainingKcal - n.calories) / Math.max(remainingKcal, 300)
      const protBonus = remainingProteins > 8 ? Math.min(1, n.proteins / Math.max(12, remainingProteins)) : 0
      list.push({ candidate: c, cal: Math.round(n.calories), prot: n.proteins, score: calFit + protBonus * 0.9 })
    }
    return list.sort((a, b) => b.score - a.score)
  }, [past, recipes, meal, remainingKcal, remainingProteins])

  const shown = useMemo(() => {
    if (pool.length <= 3) return pool
    const top = pool.slice(0, Math.min(pool.length, 12))
    const offset = (seed * 3) % top.length
    const out = []
    for (let i = 0; i < 3; i++) out.push(top[(offset + i) % top.length])
    return out
  }, [pool, seed])

  async function add(c: Candidate) {
    const n = calcNutrition(c, c.quantity)
    await onPick({
      foodId: c.foodId,
      recipeId: c.recipeId,
      foodName: c.name,
      quantity: c.quantity,
      baseUnit: c.unit,
      portionLabel: c.portionLabel,
      ...n,
    })
    vibrate()
    chime('pop')
    const k = habitKey({ foodName: c.name, baseUnit: c.unit, portionLabel: c.portionLabel })
    setAddedKey(k)
    setTimeout(() => setAddedKey(null), 900)
  }

  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <div className="sheet sm:max-w-md">
        <div className="drag-handle">
          <div className="w-9 h-1 bg-gray-200 rounded-full" />
        </div>
        <div className="flex items-center gap-2 px-4 py-3.5 border-b border-gray-100">
          <span className="w-9 h-9 rounded-xl bg-green-50 text-green-700 grid place-items-center shrink-0">
            <Dices size={19} />
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="font-display text-lg font-extrabold text-gray-900 leading-tight">{T('Qu’est-ce qui rentre ?')}</h2>
            <p className="text-xs text-gray-400">
              {T('Reste : {0} kcal · {1} g prot. ({2})', Math.max(0, Math.round(remainingKcal)), Math.max(0, Math.round(remainingProteins)), MEAL_META[meal].label)}
            </p>
          </div>
          <button aria-label={T('Fermer')} onClick={onClose} className="p-2 -mr-1 text-gray-400 active:bg-gray-100 rounded-xl">
            <X size={20} />
          </button>
        </div>

        <div className="p-4 space-y-2.5 overflow-y-auto" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
          {shown.length === 0 ? (
            <p className="text-center text-sm text-gray-400 py-8 px-4">
              {T('Note quelques repas ou recettes pour débloquer des idées sur mesure.')}
            </p>
          ) : (
            <>
              {shown.map(({ candidate: c, cal, prot }) => {
                const k = habitKey({ foodName: c.name, baseUnit: c.unit, portionLabel: c.portionLabel })
                const justAdded = addedKey === k
                const unitTxt = c.portionLabel ? T(c.portionLabel) : c.unit === 1 ? T('u') : 'g'
                return (
                  <div key={k} className="flex items-center gap-3 p-3 rounded-2xl bg-gray-50 border border-gray-100">
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-semibold text-gray-800 truncate">{c.name}</p>
                      <p className="text-xs text-gray-400 tabular-nums">
                        {T('{0} {1} · {2} kcal · P:{3}g', c.quantity, unitTxt, cal, prot)}
                      </p>
                    </div>
                    <button
                      aria-label={T('Ajouter {0}', c.name)}
                      onClick={() => add(c)}
                      className={`w-11 h-11 rounded-[14px] grid place-items-center shrink-0 active:scale-90 transition-transform ${
                        justAdded ? 'bg-lime text-ink' : 'bg-accent text-on-accent'
                      }`}
                    >
                      {justAdded ? <Check size={20} strokeWidth={3} /> : <Plus size={20} strokeWidth={2.6} />}
                    </button>
                  </div>
                )
              })}
              {pool.length > 3 && (
                <button
                  type="button"
                  onClick={() => { vibrate(15); chime('pop'); setSeed(s => s + 1) }}
                  className="btn-secondary w-full flex items-center justify-center gap-2 mt-2"
                >
                  <Dices size={16} /> {T('D’autres idées')}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </>
  )
}
