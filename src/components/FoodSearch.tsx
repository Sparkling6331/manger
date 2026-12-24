import { T, foodName } from '../i18n.ts'
import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { X, Search, Plus, Check, ChevronLeft } from 'lucide-react'
import { db } from '../db'
import { calcNutrition, normalize, round, today, vibrate } from '../utils'
import { chime } from '../fx'
import { newId } from '../sync/identity'
import { habitKey, rankHabits } from '../habits'
import { fromEntry, fromFood, fromRecipe, rank, searchBase, type Candidate } from '../foodSearch'
import SheetHint from './SheetHint'
import QuantityControls from './QuantityControls'
import { signal, useGuide } from '../guide'
import { useProductBase } from '../productBase'
import { OFF_LIMIT_KEY, OFF_LIMIT_DEFAULT } from '../pages/Profile'
import { MEAL_META, MEAL_ORDER, type MealType } from '../types'

type Mode = 'search' | 'quantity' | 'manual'
type ManualUnit = '100g' | 'portion'

interface ManualForm {
  name: string
  calories: number
  proteins: number
  carbs: number
  fats: number
}

interface NewEntry {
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
}

type Undo = () => unknown

// On a phone the keyboard would hide the usual foods, so it only opens on demand.
const HAS_KEYBOARD = window.matchMedia('(pointer: fine)').matches

interface Props {
  /** When set, the sheet stays open so several foods can be added in a row. */
  meal?: MealType
  onMealChange?: (meal: MealType) => void
  /** May return a function that takes the addition back. */
  onAdd: (entry: NewEntry) => void | Undo | Promise<void | Undo>
  onClose: () => void
}

const keyOf = (c: Candidate) => habitKey({ foodName: c.name, baseUnit: c.unit, portionLabel: c.portionLabel })

const localName = (c: Candidate): Candidate => ({ ...c, name: foodName(c.name) })

function unitOf(c: Candidate): string {
  if (c.portionLabel) return T(c.portionLabel)
  if (c.unit !== 1) return 'g'
  return c.recipeId ? T('part') : T('u')
}

// ── shared sub-components ──────────────────────────────

function MacroGrid({ cal, prot, carbs, fats }: { cal: number; prot: number; carbs: number; fats: number }) {
  return (
    <div className="bg-green-50 rounded-2xl p-4 grid grid-cols-4 gap-1 text-center">
      {[
        { val: Math.round(cal), label: T('kcal') },
        { val: prot, label: T('prot.') },
        { val: carbs, label: T('gluc.') },
        { val: fats, label: T('lip.') },
      ].map(({ val, label }) => (
        <div key={label}>
          <p className="text-base font-bold text-gray-800">{val}</p>
          <p className="text-[11px] text-gray-400">{label}</p>
        </div>
      ))}
    </div>
  )
}

function ActionBar({ onBack, onConfirm }: { onBack: () => void; onConfirm: () => void }) {
  return (
    <div
      className="shrink-0 px-4 pt-3 border-t border-gray-100 flex gap-3 bg-card"
      style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
    >
      <button onClick={onBack} className="btn-secondary px-5">{T('Retour')}</button>
      <button onClick={onConfirm} className="btn-primary flex-1">{T('Ajouter')}</button>
    </div>
  )
}

function SheetHeader({ onBack, onClose, title }: { onBack: () => void; onClose: () => void; title?: string }) {
  return (
    <div className="flex items-center gap-1 px-3 py-2.5 border-b border-gray-100 shrink-0">
      <button aria-label={T('Retour')} onClick={onBack} className="text-gray-400 p-2 active:bg-gray-100 rounded-xl">
        <ChevronLeft size={22} />
      </button>
      {title && <span className="text-base font-semibold text-gray-800 flex-1 truncate">{title}</span>}
      <button aria-label={T('Fermer')} onClick={onClose} className="text-gray-400 p-2 active:bg-gray-100 rounded-xl">
        <X size={20} />
      </button>
    </div>
  )
}

export default function FoodSearch({ meal, onMealChange, onAdd, onClose }: Props) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Candidate | null>(null)
  const [quantity, setQuantity] = useState('')
  const [mode, setMode] = useState<Mode>('search')
  const [manual, setManual] = useState<ManualForm>({ name: '', calories: 0, proteins: 0, carbs: 0, fats: 0 })
  const [manualQty, setManualQty] = useState('100')
  const [manualUnit, setManualUnit] = useState<ManualUnit>('100g')
  const [portionLabel, setPortionLabel] = useState(T('portion'))
  const [portionWeight, setPortionWeight] = useState('')
  const [added, setAdded] = useState<{ key: string; text: string; undo?: Undo }[]>([])
  // After the first letter the sheet keeps its full height, so the field stays in place under the finger.
  const [tall, setTall] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)

  const foods = useLiveQuery(() => db.foods.toArray(), [])
  const recipes = useLiveQuery(() => db.recipes.toArray(), [])
  const past = useLiveQuery(() => db.mealEntries.toArray(), [])

  // Ranked once per meal, so the list does not move under the finger after each addition.
  const ready = past !== undefined
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const habits = useMemo(() => rankHabits(past ?? [], meal, today())
    .map(h => localName(fromEntry(h.last))), [ready, meal])

  /** Everything known on this device; foods already eaten come with their last quantity. */
  const own = useMemo(() => {
    const eaten = new Set(habits.map(keyOf))
    return [
      ...habits.map((c, i) => ({ ...c, popularity: Math.max(100, 100_000 / (i + 1)) })),
      ...[
        ...(recipes ?? []).map(fromRecipe),
        ...(foods ?? []).filter(f => f.category !== 'recipe').map(fromFood),
      ].map(localName).filter(c => !eaten.has(keyOf(c))),
    ]
  }, [habits, foods, recipes])
  const base = useProductBase()
  const searching = normalize(query).trim().length > 0

  // Own foods first, then the products shipped with the app. Letters show at once even if the list lags behind.
  const asked = useDeferredValue(query)
  const results = useMemo(() => {
    if (!normalize(asked).trim()) return habits.slice(0, 20)
    const limit = parseInt(localStorage.getItem(OFF_LIMIT_KEY) ?? '') || OFF_LIMIT_DEFAULT
    const find = (typos: boolean) => {
      const mine = rank(own, asked, typos).slice(0, 30)
      return typeof base === 'string' ? mine : [...mine, ...searchBase(base, asked, typos, mine, limit)]
    }
    const exact = find(false)
    return exact.length || base === 'loading' ? exact : find(true)
  }, [asked, habits, own, base])

  // ── handlers ──────────────────────────────────────────

  async function finish(entry: NewEntry) {
    vibrate()
    chime('pop')
    const undo = await onAdd(entry)
    signal(meal ? 'food-added' : 'ingredient-added')
    if (!meal) return onClose()
    const unit = unitOf({ ...entry, name: entry.foodName, unit: entry.baseUnit })
    setAdded(a => [...a, { key: habitKey(entry), text: `${entry.foodName}, ${entry.quantity} ${unit}`, undo: undo || undefined }])
    setQuery('')
    setMode('search')
    listRef.current?.scrollTo(0, 0)
  }

  /** Puts a food in the personal index, so it is found offline and on every device. */
  async function saveFood(food: { name: string; unit: number; portionLabel?: string; calories: number; proteins: number; carbs: number; fats: number }, category: string) {
    const existing = await db.foods.where('name').equals(food.name).first()
    if (existing) return existing.id
    const id = newId()
    await db.foods.add({ ...food, id, category })
    return id
  }

  async function addCandidate(c: Candidate, qty: number) {
    if (!qty || qty <= 0) return
    const { name, unit, portionLabel, calories, proteins, carbs, fats } = c
    const foodId = c.isNew ? await saveFood({ name, unit, portionLabel, calories, proteins, carbs, fats }, 'off') : c.foodId
    await finish({ foodId, recipeId: c.recipeId, foodName: name, quantity: qty, baseUnit: unit, portionLabel, ...calcNutrition(c, qty) })
  }

  function open(c: Candidate) {
    setSelected(c)
    setQuantity(String(c.quantity))
    setMode('quantity')
  }

  function undoLast() {
    added.at(-1)?.undo?.()
    setAdded(a => a.slice(0, -1))
  }

  function openManual() {
    setManual({ name: query.trim(), calories: 0, proteins: 0, carbs: 0, fats: 0 })
    setManualQty('100')
    setManualUnit('100g')
    setPortionLabel(T('portion'))
    setPortionWeight('')
    setMode('manual')
  }

  async function handleAddManual() {
    const isPortion = manualUnit === 'portion'
    const label = isPortion ? (portionLabel.trim() || T('portion')) : undefined
    const perUnit = isPortion ? (parseFloat(portionWeight) || 100) / 100 : 1
    const food = {
      name: manual.name.trim() || T('Aliment personnalisé'),
      unit: isPortion ? 1 : 100,
      portionLabel: label,
      calories: round(manual.calories * perUnit),
      proteins: round(manual.proteins * perUnit),
      carbs: round(manual.carbs * perUnit),
      fats: round(manual.fats * perUnit),
    }
    const qty = parseFloat(manualQty) || food.unit
    const foodId = manual.name.trim() ? await saveFood(food, 'custom') : undefined
    await finish({ foodId, foodName: food.name, quantity: qty, baseUnit: food.unit, portionLabel: label, ...calcNutrition(food, qty) })
  }

  // ── previews ───────────────────────────────────────────

  const qty = parseFloat(quantity)
  const preview = selected && qty ? calcNutrition(selected, qty) : null

  const recentQuantities = useMemo(() => {
    if (!selected || !past?.length) return []
    const target = keyOf(selected)
    const vals: number[] = []
    for (let i = past.length - 1; i >= 0 && vals.length < 3; i--) {
      const e = past[i]
      if (habitKey({ foodName: foodName(e.foodName), baseUnit: e.baseUnit, portionLabel: e.portionLabel }) === target) {
        if (!vals.includes(e.quantity)) vals.push(e.quantity)
      }
    }
    return vals
  }, [selected, past])

  const manualRatio = manualUnit === 'portion'
    ? (parseFloat(manualQty) || 1) * (parseFloat(portionWeight) || 100) / 100
    : (parseFloat(manualQty) || 100) / 100
  const manualPreview = {
    calories: round(manual.calories * manualRatio), proteins: round(manual.proteins * manualRatio),
    carbs: round(manual.carbs * manualRatio), fats: round(manual.fats * manualRatio),
  }

  const last = added.at(-1)

  const guide = useGuide()
  // In a tour, or while a new person adds a first food.
  const teaching = guide.tour ? guide.step?.sheet || !meal : !!meal && guide.mode === 'run'
  const hint = !teaching ? null
    : added.length > 0 && !searching && mode === 'search' ? (guide.tour || added.length === 1 ? T('C’est noté ! Ajoute autre chose, ou touche « Terminé ».') : null)
    : !guide.tour && guide.next?.id !== 'food' ? null
    : mode === 'quantity' ? T('Indique la quantité, puis touche « Ajouter ».')
    : mode === 'manual' ? T('Recopie les valeurs de l’emballage, puis touche « Ajouter ».')
    : searching ? T('Touche + pour l’ajouter tel quel, ou son nom pour changer la quantité.')
    : T('Tape le nom d’un aliment, par exemple « banane ».')

  // ── render ─────────────────────────────────────────────

  return (
    <>
      {/* Backdrop */}
      <div className="backdrop" onClick={onClose} />

      {/* Bottom sheet on mobile, centered modal on desktop */}
      <div className={`sheet ${tall && mode === 'search' ? 'h-[92dvh]' : ''}`}>

        <div className="drag-handle">
          <div className="w-9 h-1 bg-gray-200 rounded-full" />
        </div>

        <SheetHint text={hint} />

        {/* ── SEARCH ── */}
        {mode === 'search' && (
          <>
            {meal && (
              <div className="grid grid-cols-4 gap-1.5 px-3 pt-3 shrink-0" role="group" aria-label={T('Repas')}>
                {MEAL_ORDER.map(m => (
                  <button
                    key={m}
                    aria-pressed={m === meal}
                    onClick={() => onMealChange?.(m)}
                    className={`min-h-10 rounded-xl text-[13px] max-[359px]:text-[11.5px] font-semibold ${m === meal ? 'bg-accent text-on-accent' : 'text-gray-500 active:bg-gray-50'}`}
                  >
                    {m === 'breakfast' ? T('Matin') : MEAL_META[m].label}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center gap-1 px-3 py-2.5 border-b border-gray-100 shrink-0">
              <div className="search-box">
                <Search size={17} className="text-gray-400 shrink-0" />
                <input
                  autoFocus={HAS_KEYBOARD || !meal}
                  type="text"
                  enterKeyHint="search"
                  autoCorrect="off"
                  aria-label={T('Rechercher un aliment')}
                  placeholder={T('Rechercher un aliment…')}
                  className="flex-1 text-base bg-transparent min-w-0 py-2.5"
                  value={query}
                  onChange={e => { setTall(true); setQuery(e.target.value); listRef.current?.scrollTo(0, 0) }}
                  onKeyDown={e => {
                    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                    if (HAS_KEYBOARD && results[0]) { e.preventDefault(); open(results[0]) } else e.currentTarget.blur()
                  }}
                />
                {query && <button aria-label={T('Vider la recherche')} onClick={() => setQuery('')} className="p-1 text-gray-400"><X size={17} /></button>}
              </div>
              <button onClick={onClose} className="shrink-0 text-green-600 text-[15px] font-bold px-2 py-2.5">
                {added.length ? T('Terminé ({0})', added.length) : T('Fermer')}
              </button>
            </div>

            <div ref={listRef} className="overflow-y-auto overflow-x-hidden flex-1 min-h-0 pb-safe">
              {!searching && last && (
                <div className="flex items-center gap-2 mx-4 mt-3 pl-4 pr-1 min-h-11 rounded-xl bg-green-50 text-green-700 text-sm font-semibold" role="status">
                  <Check size={17} strokeWidth={3} className="shrink-0" />
                  <span className="flex-1 min-w-0 truncate">{last.text}</span>
                  {last.undo && <button onClick={undoLast} className="shrink-0 min-h-10 px-3 underline underline-offset-4">{T('Annuler')}</button>}
                </div>
              )}
              {!searching && (habits.length > 0
                ? <p className="section-label px-5 pt-4 pb-1">{T('Habituels')}</p>
                : <p className="text-center text-sm text-gray-400 py-12 px-6">{T('Tape un aliment, un plat ou une marque. Ceux que tu manges souvent apparaîtront ici.')}</p>
              )}

              {results.map((c, i) => {
                const count = added.filter(a => a.key === keyOf(c)).length
                return (
                  <div key={`${keyOf(c)}|${c.calories}|${i}`} className="flex items-center border-b border-gray-100 last:border-0">
                    <button onClick={() => open(c)} className="flex-1 min-w-0 pl-5 py-3 text-left active:bg-gray-50">
                      <p className="text-[15px] leading-snug font-medium text-gray-800 line-clamp-2">{c.name}</p>
                      <p className="text-[13px] text-gray-400">{T('{0} {1} · {2} kcal', c.quantity, unitOf(c), Math.round(calcNutrition(c, c.quantity).calories))}</p>
                    </button>
                    <button
                      aria-label={T('Ajouter {0}, {1} {2}', c.name, c.quantity, unitOf(c))}
                      onClick={() => addCandidate(c, c.quantity)}
                      className={`m-2 mr-4 w-11 h-11 shrink-0 rounded-[14px] grid place-items-center font-bold active:scale-90 transition-transform ${
                        count ? 'bg-lime text-ink' : 'bg-green-50 text-green-700'
                      }`}
                    >
                      {count > 1 ? `×${count}` : count ? <Check size={20} strokeWidth={3} /> : <Plus size={20} strokeWidth={2.6} />}
                    </button>
                  </div>
                )
              })}

              {searching && (
                <div className="p-4 space-y-3">
                  {base === 'failed' && <p className="text-center text-sm text-gray-400">{T('Les produits du commerce n’ont pas pu être chargés. Tes aliments restent disponibles.')}</p>}
                  {results.length === 0 && (
                    <p className="text-center text-sm text-gray-400 py-4">{base === 'loading' ? T('Chargement des produits…') : T('Aucun résultat pour « {0} »', query.trim())}</p>
                  )}
                  <button onClick={openManual} className="btn-secondary w-full flex items-center justify-center gap-2">
                    <Plus size={16} /> {T('Saisir à la main')}
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {/* ── QUANTITY ── */}
        {mode === 'quantity' && selected && (
          <>
            <SheetHeader onClose={onClose} onBack={() => setMode('search')} title={selected.name} />

            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
              <div className="px-6 py-5 space-y-5">
                <p className="text-sm text-gray-400 text-center leading-relaxed">{T('{0} : {1} kcal · P:{2}g G:{3}g L:{4}g', selected.unit === 1 ? `1 ${unitOf(selected)}` : `${selected.unit} g`, Math.round(selected.calories), round(selected.proteins), round(selected.carbs), round(selected.fats))}</p>

                <div className="flex items-center justify-center gap-4">
                  <input
                    autoFocus={HAS_KEYBOARD}
                    aria-label={T('Quantité')}
                    onFocus={e => e.target.select()}
                    type="number"
                    inputMode="decimal"
                    className="w-36 border-2 border-gray-200 focus:border-green-400 rounded-2xl px-4 py-3 text-center text-4xl font-bold outline-none transition-colors"
                    value={quantity}
                    onChange={e => setQuantity(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && addCandidate(selected, qty)}
                  />
                  <span className="text-lg text-gray-500 font-medium">
                    {unitOf(selected)}
                  </span>
                </div>

                <QuantityControls
                  value={quantity}
                  onChange={setQuantity}
                  unit={selected.unit}
                  unitLabel={unitOf(selected)}
                  recent={recentQuantities}
                />

                {preview && (
                  <MacroGrid cal={preview.calories} prot={preview.proteins} carbs={preview.carbs} fats={preview.fats} />
                )}
              </div>

              {/* Boutons collés au contenu, pas en bas du sheet */}
              <div
                className="px-4 flex gap-3 border-t border-gray-100 pt-3"
                style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
              >
                <button onClick={() => setMode('search')} className="btn-secondary px-5">{T('Retour')}</button>
                <button onClick={() => addCandidate(selected, qty)} className="btn-primary flex-1">{T('Ajouter')}</button>
              </div>
            </div>
          </>
        )}

        {/* ── MANUAL ── */}
        {mode === 'manual' && (
          <>
            <SheetHeader onClose={onClose} onBack={() => setMode('search')} title={T('Saisie manuelle')} />

            <div className="overflow-y-auto overflow-x-hidden flex-1 min-h-0 px-4 py-5 space-y-5">
              <div>
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{T('Nom')}</label>
                <input
                  type="text"
                  className="w-full border border-gray-200 rounded-xl px-4 py-3.5 mt-1.5 text-base"
                  value={manual.name}
                  onChange={e => setManual(m => ({ ...m, name: e.target.value }))}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider block mb-2">{T('Valeurs pour 100g')}</label>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { key: 'calories' as const, label: T('Calories'), unit: T('kcal') },
                    { key: 'proteins' as const, label: T('Protéines'), unit: 'g' },
                    { key: 'carbs' as const, label: T('Glucides'), unit: 'g' },
                    { key: 'fats' as const, label: T('Lipides'), unit: 'g' },
                  ].map(({ key, label, unit }) => (
                    <div key={key}>
                      <label className="text-xs text-gray-500">{label}</label>
                      <div className="flex items-center gap-1.5 mt-1">
                        <input
                          type="number"
                          inputMode="decimal"
                          className="flex-1 border border-gray-200 rounded-xl px-2 py-3 text-base text-center min-w-0"
                          value={manual[key] || ''}
                          onChange={e => setManual(m => ({ ...m, [key]: parseFloat(e.target.value) || 0 }))}
                        />
                        <span className="text-xs text-gray-400 shrink-0 w-7">{unit}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider block mb-1.5">{T('Type de portion')}</label>
                <div className="flex rounded-xl border border-gray-200 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => { setManualUnit('100g'); setManualQty('100') }}
                    className={`flex-1 py-3 text-sm font-medium transition-colors ${manualUnit === '100g' ? 'bg-accent text-on-accent' : 'text-gray-600 active:bg-gray-50'}`}
                  >{T('Pour 100g')}</button>
                  <button
                    type="button"
                    onClick={() => { setManualUnit('portion'); setManualQty('1') }}
                    className={`flex-1 py-3 text-sm font-medium transition-colors ${manualUnit === 'portion' ? 'bg-accent text-on-accent' : 'text-gray-600 active:bg-gray-50'}`}
                  >{T('Par portion')}</button>
                </div>
              </div>

              {manualUnit === 'portion' && (
                <div className="grid grid-cols-2 gap-3 bg-green-50 rounded-2xl p-4">
                  <div>
                    <label className="text-xs text-gray-500">{T('Nom de la portion')}</label>
                    <input
                      type="text"
                      placeholder={T('part, tranche…')}
                      className="w-full border border-gray-200 rounded-xl px-3 py-3 mt-1 text-base bg-card"
                      value={portionLabel}
                      onChange={e => setPortionLabel(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-500">{T('Poids (g)')}</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder={T('ex : {0}', 150)}
                      className="w-full border border-gray-200 rounded-xl px-3 py-3 mt-1 text-base bg-card text-center"
                      value={portionWeight}
                      onChange={e => setPortionWeight(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{T('Quantité à ajouter')}</label>
                <div className="flex items-center gap-3 mt-1.5">
                  <input
                    type="number"
                    inputMode="decimal"
                    className="w-28 border border-gray-200 rounded-xl px-3 py-3 text-base text-center"
                    value={manualQty}
                    onChange={e => setManualQty(e.target.value)}
                  />
                  <span className="text-base text-gray-500">
                    {manualUnit === 'portion' ? (portionLabel.trim() || T('portion')) : 'g'}
                  </span>
                </div>
              </div>

              {(manual.calories > 0 || manual.proteins > 0) && (
                <MacroGrid cal={manualPreview.calories} prot={manualPreview.proteins} carbs={manualPreview.carbs} fats={manualPreview.fats} />
              )}
            </div>

            <ActionBar onBack={() => setMode('search')} onConfirm={handleAddManual} />
          </>
        )}

      </div>
    </>
  )
}
