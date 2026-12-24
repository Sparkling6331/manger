import { useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { useSync } from './sync/engine'
import { isExample } from './utils'

/**
 * First steps. A step is read from the person's data, never from a counter, so the guide
 * survives a reload and follows someone who does things in another order.
 * The control to press is outlined in CSS: <body data-coach="x"> and data-guide="x" on the control.
 */
export type StepId = 'food' | 'goals' | 'drive'
export interface Step { id: StepId; label: string; done: boolean }
/** A one-off pointer asked from the help page. */
export interface Tip { path: string; target: string; text: string }

const KEY = 'manger.guide' // absent: never started
const OLD_KEY = 'manger.welcomed' // put off in version 2.8 or 2.9

interface State { mode: 'new' | 'run' | 'off'; tip: Tip | null }
function read(): State['mode'] {
  const stored = localStorage.getItem(KEY)
  if (stored === 'run' || stored === 'off') return stored
  return localStorage.getItem(OLD_KEY) === '1' ? 'off' : 'new'
}
let state: State = { mode: read(), tip: null }
const listeners = new Set<() => void>()
function set(next: Partial<State>) { state = { ...state, ...next }; listeners.forEach(fn => fn()) }

export function startGuide() { localStorage.setItem(KEY, 'run'); set({ mode: 'run', tip: null }) }
export function stopGuide() { localStorage.setItem(KEY, 'off'); set({ mode: 'off', tip: null }) }
export function setTip(tip: Tip | null) { set({ tip }) }
/** The device goes back to a first visit. */
export function resetGuide() {
  localStorage.removeItem(KEY)
  localStorage.removeItem(OLD_KEY)
  set({ mode: 'new', tip: null })
}

export function useGuide() {
  const { mode, tip } = useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn) }, () => state)
  const sync = useSync()
  const meals = useLiveQuery(() => db.mealEntries.count())
  const profile = useLiveQuery(() => db.profile.get(1))
  const ready = meals !== undefined && profile !== undefined
  const steps: Step[] = [
    { id: 'food', label: 'Noter un premier aliment', done: !!meals },
    { id: 'goals', label: 'Régler mes objectifs', done: ready && !isExample(profile) },
    { id: 'drive', label: 'Mettre mes repas à l’abri', done: sync.status !== 'off' },
  ]
  const next = ready ? steps.find(s => !s.done) ?? null : null
  // Someone who already has a profile knows the app: no first steps unless they ask.
  const offered = ready && !!next && (mode === 'run' || (mode === 'new' && isExample(profile)))
  return { mode, tip, ready, steps, next, offered }
}
