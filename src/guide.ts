import { T } from './i18n.ts'
import { useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { useSync } from './sync/engine'
import { TOURS, type TourId, type TourStep } from './tours'
import { isExample } from './utils'

/**
 * First steps. A step is read from the person's data, never from a counter, so the guide
 * survives a reload and follows someone who does things in another order.
 * The control to press is outlined in CSS: <body data-coach="x"> and data-guide="x" on the control.
 */
export type StepId = 'food' | 'goals' | 'drive'
export interface Step { id: StepId; label: string; done: boolean }

const KEY = 'manger.guide' // absent: never started
const OLD_KEY = 'manger.welcomed' // put off in version 2.8 or 2.9

interface State { mode: 'new' | 'run' | 'off'; tour: { id: TourId; at: number } | null }
function read(): State['mode'] {
  const stored = localStorage.getItem(KEY)
  if (stored === 'run' || stored === 'off') return stored
  return localStorage.getItem(OLD_KEY) === '1' ? 'off' : 'new'
}
let state: State = { mode: read(), tour: null }
const listeners = new Set<() => void>()
function set(next: Partial<State>) { state = { ...state, ...next }; listeners.forEach(fn => fn()) }

export function startGuide() { localStorage.setItem(KEY, 'run'); set({ mode: 'run', tour: null }) }
export function stopGuide() { localStorage.setItem(KEY, 'off'); set({ mode: 'off', tour: null }) }
export function startTour(id: TourId) { set({ tour: { id, at: 0 } }) }
export function endTour() { set({ tour: null }) }
/** Moves in the running tour and returns the new step, or null when the tour is over. */
export function moveTour(by: number): TourStep | null {
  if (!state.tour) return null
  const at = state.tour.at + by
  const step: TourStep | undefined = TOURS[state.tour.id][at]
  set({ tour: step ? { ...state.tour, at } : null })
  return step ?? null
}
/** Tells the running tour that something was really done. */
export function signal(event: string) {
  const step: TourStep | undefined = state.tour ? TOURS[state.tour.id][state.tour.at] : undefined
  const by = step?.on?.[event]
  if (by) moveTour(by)
}
/** The device goes back to a first visit. */
export function resetGuide() {
  localStorage.removeItem(KEY)
  localStorage.removeItem(OLD_KEY)
  set({ mode: 'new', tour: null })
}

export function useGuide() {
  const { mode, tour } = useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn) }, () => state)
  const step: TourStep | null = tour ? TOURS[tour.id][tour.at] : null
  const sync = useSync()
  const meals = useLiveQuery(() => db.mealEntries.count())
  const profile = useLiveQuery(() => db.profile.get(1))
  const ready = meals !== undefined && profile !== undefined
  const steps: Step[] = [
    { id: 'food', label: T('Noter un premier aliment'), done: !!meals },
    { id: 'goals', label: T('Régler mes objectifs'), done: ready && !isExample(profile) },
    { id: 'drive', label: T('Mettre mes repas à l’abri'), done: sync.status !== 'off' },
  ]
  const next = ready ? steps.find(s => !s.done) ?? null : null
  // Someone who already has a profile knows the app: no first steps unless they ask.
  const offered = ready && !!next && (mode === 'run' || (mode === 'new' && isExample(profile)))
  return { mode, tour, step, ready, steps, next, offered }
}
