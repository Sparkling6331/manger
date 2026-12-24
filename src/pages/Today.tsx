import { T, foodName } from '../i18n.ts'
import { useEffect, useState, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useSwipe } from '../hooks/useSwipe'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, X, ChevronLeft, ChevronRight, Copy, Trash2, Dices, BookmarkPlus, Droplets } from 'lucide-react'
import { db } from '../db'
import { dismissToast, toast } from '../toast'
import { needsAction, useSync } from '../sync/engine'
import { DEFAULT_GOALS, today, shiftDate, formatDateLong, formatDateMedium, sumEntries, round, vibrate } from '../utils'
import { newId } from '../sync/identity'
import { celebrateOnce, chime } from '../fx'
import SwipeableRow from '../components/SwipeableRow'
import { signal } from '../guide'
import SyncPill from '../components/SyncPill'
import SheetHint from '../components/SheetHint'
import Welcome from '../components/Welcome'
import { MEAL_META, MEAL_ORDER, type MealType, type MealEntry } from '../types'
import MacroProgress from '../components/MacroProgress'
import FoodSearch from '../components/FoodSearch'
import QuantityControls from '../components/QuantityControls'
import MacroIdeas from '../components/MacroIdeas'
import { PromptDialog } from '../components/ConfirmDialog'

type NewEntry = Omit<MealEntry, 'id' | 'date' | 'meal'>

export const WATER_KEY = 'manger.water'
const WATER_GOAL = 8

function readWaterMap(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(WATER_KEY) || '{}') } catch { return {} }
}

function mealForNow(): MealType {
  const h = new Date().getHours()
  return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 18 ? 'snack' : 'dinner'
}

function relativeDay(date: string): string | null {
  const now = today()
  if (date === now) return T('Aujourd’hui')
  if (date === shiftDate(now, -1)) return T('Hier')
  if (date === shiftDate(now, 1)) return T('Demain')
  return null
}

export default function Today() {
  const location = useLocation()
  const sync = useSync()
  const [currentDate, setCurrentDate] = useState<string>(
    () => (location.state as { date?: string } | null)?.date ?? today()
  )
  const [addingMeal, setAddingMeal] = useState<MealType | null>(null)
  const [showIdeas, setShowIdeas] = useState(false)
  const [savingComboMeal, setSavingComboMeal] = useState<MealType | null>(null)
  const [waterMap, setWaterMap] = useState<Record<string, number>>(readWaterMap)
  const [editingEntry, setEditingEntry] = useState<MealEntry | null>(null)
  const [editQty, setEditQty] = useState('')
  const [editMeal, setEditMeal] = useState<MealType>('breakfast')
  const [replacingEntry, setReplacingEntry] = useState<MealEntry | null>(null)
  const [swipedId, setSwipedId] = useState<number | null>(null)
  const dateInputRef = useRef<HTMLInputElement>(null)

  const dateSwipe = useSwipe({
    onSwipeLeft: () => navigateDate(1),
    onSwipeRight: () => navigateDate(-1),
  })
  const editSwipe = useSwipe({ onSwipeRight: () => setEditingEntry(null) })

  const profile = useLiveQuery(() => db.profile.get(1))
  const entries = useLiveQuery(() => db.mealEntries.where('date').equals(currentDate).toArray(), [currentDate])
  const yesterday = useLiveQuery(() => db.mealEntries.where('date').equals(shiftDate(currentDate, -1)).toArray(), [currentDate])

  const totals = sumEntries(entries ?? [])
  const goals = profile?.goals ?? DEFAULT_GOALS
  const remainingKcal = goals.calories - totals.calories
  const waterCount = waterMap[currentDate] ?? 0

  function setWater(next: number) {
    const clamped = Math.max(0, Math.min(WATER_GOAL, next))
    const updated = { ...waterMap, [currentDate]: clamped }
    if (clamped === 0) delete updated[currentDate]
    setWaterMap(updated)
    try { localStorage.setItem(WATER_KEY, JSON.stringify(updated)) } catch { /* ignore */ }
    vibrate(15)
    if (clamped === WATER_GOAL && waterCount < WATER_GOAL) {
      celebrateOnce(`water-${currentDate}`, 40)
      toast(T('Hydratation au top !'))
    } else {
      chime('water')
    }
  }

  // The installed app stays open for days: when it comes back on a new day, follow it.
  useEffect(() => {
    let day = today()
    const check = () => {
      const now = today()
      if (document.visibilityState !== 'visible' || now === day) return
      const previous = day
      day = now
      setCurrentDate(d => (d === previous ? now : d))
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])

  const searching = !!addingMeal, editing = !!editingEntry
  useEffect(() => signal(searching ? 'search-open' : 'search-closed'), [searching])
  useEffect(() => signal(editing ? 'edit-open' : 'edit-closed'), [editing])

  function navigateDate(delta: number) {
    setCurrentDate(prev => shiftDate(prev, delta))
  }

  async function handleAddEntry(meal: MealType, data: NewEntry) {
    const id = await db.mealEntries.add({ ...data, date: currentDate, meal })
    return () => db.mealEntries.delete(id as number)
  }

  async function saveMealAsRecipe(meal: MealType, name: string) {
    const mealEntries = (entries ?? []).filter(e => e.meal === meal)
    if (!mealEntries.length) return
    const sum = sumEntries(mealEntries)
    const ingredients = mealEntries.map(e => ({
      name: e.foodName,
      quantity: e.quantity,
      proteins: e.proteins,
      fats: e.fats,
      carbs: e.carbs,
      calories: e.calories,
    }))
    await db.recipes.add({
      name,
      servings: 1,
      ingredients,
      per100g: sum,
    })
    await db.foods.add({
      id: newId(),
      name,
      unit: 1,
      portionLabel: T('part'),
      calories: sum.calories,
      proteins: sum.proteins,
      carbs: sum.carbs,
      fats: sum.fats,
      category: 'recipe',
    })
    setSavingComboMeal(null)
    vibrate()
    chime('pop')
    toast(T('Recette « {0} » enregistrée', name))
  }

  async function copyFromYesterday(meal?: MealType) {
    const source = (yesterday ?? []).filter(e => !meal || e.meal === meal)
    const ids = await db.mealEntries.bulkAdd(
      source.map(e => ({ ...e, id: undefined, updatedAt: undefined, date: currentDate })),
      { allKeys: true },
    )
    vibrate()
    chime('pop')
    toast(meal ? T('{0} : repas repris', MEAL_META[meal].label) : T('Repas de la veille repris'), () => db.mealEntries.bulkDelete(ids as number[]))
  }

  async function remove(gone: MealEntry[], message: string) {
    await db.mealEntries.bulkDelete(gone.map(e => e.id!))
    vibrate()
    toast(message, () => db.mealEntries.bulkAdd(gone.map(e => ({ ...e, updatedAt: undefined }))))
  }

  function openEdit(entry: MealEntry) {
    setEditingEntry(entry)
    setEditQty(String(entry.quantity))
    setEditMeal(entry.meal)
  }

  async function handleSaveEdit() {
    if (!editingEntry) return
    const qty = parseFloat(editQty)
    if (!qty || qty <= 0) return
    const factor = qty / editingEntry.quantity
    await db.mealEntries.update(editingEntry.id!, {
      quantity: qty,
      meal: editMeal,
      calories: round(editingEntry.calories * factor),
      proteins: round(editingEntry.proteins * factor),
      carbs:    round(editingEntry.carbs    * factor),
      fats:     round(editingEntry.fats     * factor),
    })
    setEditingEntry(null)
    vibrate()
    chime('pop')
  }

  async function handleReplaceEntry(old: MealEntry, data: NewEntry) {
    await db.transaction('rw', db.mealEntries, async () => {
      await db.mealEntries.delete(old.id!)
      await db.mealEntries.add({ ...data, date: old.date, meal: old.meal })
    })
    setReplacingEntry(null)
  }

  function openSearch(meal: MealType) {
    dismissToast()
    setAddingMeal(meal)
  }

  const relative = relativeDay(currentDate)

  return (
    <div className="pb-4">
      <header className="hero rounded-b-[28px] px-4 pb-6" style={{ paddingTop: 'max(14px, env(safe-area-inset-top))' }}>
        <div className="flex items-center gap-1" {...dateSwipe}>
          <button aria-label={T('Jour précédent')} onClick={() => navigateDate(-1)} className="p-2.5 -ml-2 rounded-xl text-white active:bg-white/10">
            <ChevronLeft size={22} />
          </button>
          <button data-guide="date" className="flex-1 min-w-0 text-left relative rounded-xl" onClick={() => dateInputRef.current?.showPicker?.()}>
            <span className="block text-xs font-bold tracking-wide text-lime">{relative ?? T('Autre jour')}</span>
            <h1 className="font-display text-[22px] leading-tight font-extrabold tracking-tight text-white first-letter:uppercase truncate">
              {needsAction(sync.status) ? formatDateMedium(currentDate) : formatDateLong(currentDate)}
            </h1>
          </button>
          <input
            ref={dateInputRef}
            type="date"
            tabIndex={-1}
            aria-hidden
            className="sr-only"
            value={currentDate}
            onChange={e => e.target.value && setCurrentDate(e.target.value)}
          />
          <SyncPill />
          <button aria-label={T('Jour suivant')} onClick={() => navigateDate(1)} className="p-2.5 -mr-2 rounded-xl text-white active:bg-white/10">
            <ChevronRight size={22} />
          </button>
        </div>

        <div className="mt-5">
          <MacroProgress date={currentDate} {...totals} goals={goals} />
        </div>

        <div className="flex gap-2.5 mt-4">
          <button data-guide="add" onClick={() => openSearch(mealForNow())} className="btn-lime flex-1 flex items-center justify-center gap-2">
            <Plus size={20} strokeWidth={2.6} /> {T('Ajouter')}
          </button>
          {remainingKcal > 50 && (
            <button
              type="button"
              onClick={() => { vibrate(15); setShowIdeas(true) }}
              aria-label={T('Qu’est-ce qui rentre ?')}
              className="px-3.5 rounded-2xl bg-white/14 text-white text-sm font-bold flex items-center gap-1.5 active:bg-white/22"
            >
              <Dices size={18} /> {T('Idées')}
            </button>
          )}
          {currentDate !== today() && (
            <button onClick={() => setCurrentDate(today())} className="px-3.5 rounded-2xl bg-white/12 text-white text-sm font-semibold active:bg-white/20">{T('Aujourd’hui')}</button>
          )}
        </div>
      </header>

      <div className="px-4 pt-4 space-y-3 rise">
        <Welcome />
        {MEAL_ORDER.map(meal => {
          const meta = MEAL_META[meal]
          const mealEntries = (entries ?? []).filter(e => e.meal === meal)
          const mealCal = mealEntries.reduce((s, e) => s + e.calories, 0)
          const canCopy = entries && mealEntries.length === 0 && (yesterday ?? []).some(e => e.meal === meal)

          return (
            <section key={meal} className="card overflow-hidden">
              <div className="flex items-center gap-2 pl-3 pr-1.5 py-2.5">
                <span className="w-11 h-11 rounded-[14px] grid place-items-center text-xl shrink-0" style={{ background: meta.tint }} aria-hidden>{meta.icon}</span>
                <div className="flex-1 min-w-0">
                  <h2 className="font-display text-[17px] font-bold text-gray-800 leading-tight whitespace-nowrap pl-1">{meta.label}</h2>
                  {mealCal > 0 && <p className="text-[13px] text-gray-400 tabular-nums pl-1">{T('{0} kcal', Math.round(mealCal))}</p>}
                </div>
                {canCopy && (
                  <button className="chip shrink-0 !px-2.5" onClick={() => copyFromYesterday(meal)}>
                    <Copy size={14} /> {T('La veille')}
                  </button>
                )}
                {mealEntries.length >= 2 && (
                  <button
                    aria-label={T('Enregistrer en recette')}
                    title={T('Enregistrer en recette')}
                    onClick={() => setSavingComboMeal(meal)}
                    className="w-10 h-10 rounded-[14px] grid place-items-center text-gray-400 active:bg-green-50 active:text-green-700"
                  >
                    <BookmarkPlus size={19} />
                  </button>
                )}
                <button
                  aria-label={T('Ajouter : {0}', meta.label)}
                  onClick={() => openSearch(meal)}
                  className="w-11 h-11 rounded-[14px] grid place-items-center text-green-700 active:bg-green-50"
                >
                  <Plus size={22} strokeWidth={2.4} />
                </button>
              </div>

              {mealEntries.length > 0 && (
                <div data-guide="entry" className="border-t border-gray-100">
                  {mealEntries.map(entry => (
                    <SwipeableRow
                      key={entry.id}
                      isOpen={swipedId === entry.id}
                      onOpen={() => setSwipedId(entry.id!)}
                      onClose={() => setSwipedId(null)}
                      onDelete={() => remove([entry], T('{0} supprimé', foodName(entry.foodName)))}
                    >
                      <button
                        className="flex-1 min-w-0 flex items-center gap-3 text-left"
                        onClick={() => { setSwipedId(null); openEdit(entry) }}
                      >
                        <span className="flex-1 min-w-0">
                          <span className="block text-[15px] font-medium text-gray-800 truncate">{foodName(entry.foodName)}</span>
                          <span className="block text-[13px] text-gray-400">
                            {entry.quantity} {entry.portionLabel ? T(entry.portionLabel) : entry.baseUnit === 1 ? T('u') : 'g'}
                          </span>
                        </span>
                        <span className="text-[15px] font-semibold text-gray-700 tabular-nums">{Math.round(entry.calories)}</span>
                      </button>
                    </SwipeableRow>
                  ))}
                </div>
              )}
            </section>
          )
        })}

        {/* One-tap Hydration card */}
        <section className="card p-3.5">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-green-50 text-green-700 grid place-items-center">
                <Droplets size={17} />
              </span>
              <h2 className="font-display text-[15px] font-bold text-gray-800">{T('Eau')}</h2>
            </div>
            <span className="text-xs font-bold text-gray-400 tabular-nums">
              {T('{0} / {1} verres · {2} L', waterCount, WATER_GOAL, ((waterCount * 0.25)).toFixed(2))}
            </span>
          </div>
          <div className="grid grid-cols-8 gap-1.5" role="group" aria-label={T('Verres d’eau bus')}>
            {Array.from({ length: WATER_GOAL }, (_, i) => {
              const filled = i < waterCount
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={filled}
                  aria-label={T('{0} verres d’eau', i + 1)}
                  onClick={() => setWater(i + 1 === waterCount ? i : i + 1)}
                  className={`h-11 rounded-xl grid place-items-center transition-transform active:scale-90 ${
                    filled
                      ? 'bg-[#8fd8ea] text-[#103d39] shadow-xs'
                      : 'bg-gray-100 text-gray-300'
                  }`}
                >
                  <Droplets size={18} fill={filled ? 'currentColor' : 'none'} />
                </button>
              )
            })}
          </div>
        </section>

        {entries?.length === 0 && (yesterday ?? []).length > 0 && (
          <button onClick={() => copyFromYesterday()} className="btn-secondary w-full flex items-center justify-center gap-2">
            <Copy size={16} /> {T('Reprendre toute la veille')}
          </button>
        )}
        {(entries ?? []).length > 0 && (
          <button
            onClick={() => remove(entries!, T('Journée effacée'))}
            className="w-full py-3 text-sm font-semibold text-gray-400"
          >{T('Effacer la journée')}</button>
        )}
      </div>

      {/* Edit entry modal */}
      {editingEntry && (
        <>
          <div className="backdrop" onClick={() => setEditingEntry(null)} />
          <div className="sheet sm:max-w-sm" {...editSwipe}>
            <div className="drag-handle">
              <div className="w-9 h-1 bg-gray-200 rounded-full" />
            </div>
            <SheetHint />
            <div className="flex items-center gap-2 px-4 py-4 border-b border-gray-100">
              <p className="flex-1 font-semibold text-gray-800 truncate">{foodName(editingEntry.foodName)}</p>
              <button aria-label={T('Fermer')} onClick={() => setEditingEntry(null)} className="p-2 -mr-2 text-gray-400 active:bg-gray-100 rounded-xl">
                <X size={20} />
              </button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
              <div className="flex items-center justify-center gap-4">
                <input
                  autoFocus
                  aria-label={T('Quantité')}
                  onFocus={e => e.target.select()}
                  type="number"
                  inputMode="decimal"
                  className="w-36 border-2 border-gray-200 focus:border-green-400 rounded-2xl px-4 py-3 text-4xl font-bold text-center outline-none transition-colors"
                  value={editQty}
                  onChange={e => setEditQty(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSaveEdit()}
                />
                <span className="text-lg text-gray-400 font-medium shrink-0">
                  {editingEntry.portionLabel ? T(editingEntry.portionLabel) : editingEntry.baseUnit === 1 ? T('u') : 'g'}
                </span>
              </div>
              <QuantityControls
                value={editQty}
                onChange={setEditQty}
                unit={editingEntry.baseUnit}
                unitLabel={editingEntry.portionLabel ? T(editingEntry.portionLabel) : editingEntry.baseUnit === 1 ? T('u') : 'g'}
              />
              {parseFloat(editQty) > 0 && (() => {
                const f = parseFloat(editQty) / editingEntry.quantity
                return (
                  <div className="bg-green-50 rounded-2xl p-4 grid grid-cols-4 gap-1 text-center">
                    {[
                      { val: Math.round(editingEntry.calories * f), label: T('kcal') },
                      { val: round(editingEntry.proteins * f), label: T('prot.') },
                      { val: round(editingEntry.carbs * f), label: T('gluc.') },
                      { val: round(editingEntry.fats * f), label: T('lip.') },
                    ].map(({ val, label }) => (
                      <div key={label}>
                        <p className="text-base font-bold text-gray-800">{val}</p>
                        <p className="text-[11px] text-gray-400">{label}</p>
                      </div>
                    ))}
                  </div>
                )
              })()}
              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">{T('Déplacer vers')}</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {MEAL_ORDER.map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setEditMeal(m)}
                      className={`py-2.5 rounded-xl flex flex-col items-center gap-0.5 transition-colors ${
                        editMeal === m
                          ? 'bg-accent text-on-accent'
                          : 'bg-gray-50 text-gray-500 active:bg-gray-100'
                      }`}
                    >
                      <span className="text-base">{MEAL_META[m].icon}</span>
                      <span className="text-[10px] font-medium leading-tight text-center px-1">{MEAL_META[m].label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <button
                onClick={() => { remove([editingEntry], T('{0} supprimé', foodName(editingEntry.foodName))); setEditingEntry(null) }}
                className="w-full flex items-center justify-center gap-2 py-2 text-sm font-semibold text-red-500"
              >
                <Trash2 size={16} /> {T('Supprimer')}
              </button>
              <div className="flex gap-3">
                <button onClick={() => { setReplacingEntry(editingEntry); setEditingEntry(null) }} className="btn-secondary flex-1">{T('Changer l\'aliment')}</button>
                <button onClick={handleSaveEdit} className="btn-primary flex-1">{T('Enregistrer')}</button>
              </div>
            </div>
          </div>
        </>
      )}

      {showIdeas && (
        <MacroIdeas
          remainingKcal={remainingKcal}
          remainingProteins={goals.proteins - totals.proteins}
          meal={mealForNow()}
          onPick={data => handleAddEntry(mealForNow(), data)}
          onClose={() => setShowIdeas(false)}
        />
      )}

      <PromptDialog
        open={savingComboMeal !== null}
        title={T('Enregistrer ce repas en recette')}
        message={T('Tu pourras l’ajouter en un geste depuis la recherche.')}
        defaultValue={savingComboMeal ? MEAL_META[savingComboMeal].label : ''}
        placeholder={T('Ex : Mon petit-déj')}
        onSubmit={name => savingComboMeal && saveMealAsRecipe(savingComboMeal, name)}
        onCancel={() => setSavingComboMeal(null)}
      />

      {(addingMeal || replacingEntry) && (
        <FoodSearch
          meal={addingMeal ?? undefined}
          onMealChange={setAddingMeal}
          onAdd={data => replacingEntry
            ? handleReplaceEntry(replacingEntry, data)
            : handleAddEntry(addingMeal!, data)
          }
          onClose={() => { setAddingMeal(null); setReplacingEntry(null) }}
        />
      )}
    </div>
  )
}
