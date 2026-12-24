import { useEffect, useSyncExternalStore } from 'react'
import { lang } from './i18n.ts'
import { refreshProducts } from './productBase'

export const APP_VERSION = __APP_VERSION__

const CHECK_EVERY = 60_000
const INSTALL_TIMEOUT = 30_000

// ── Release detection ─────────────────────────────────────

let available: string | null = null
const listeners = new Set<() => void>()

/** The newer version published on the site, if any. */
export function useAvailableVersion(): string | null {
  return useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn) }, () => available)
}

function isNewer(candidate: string, current: string): boolean {
  const a = candidate.split('.').map(Number), b = current.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}

let checking = false
async function check() {
  if (checking || document.hidden) return
  checking = true
  try {
    // version.json is kept out of the offline cache, so this always asks the site.
    const res = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return
    const { version, productDates } = await res.json()
    const products = productDates?.[lang]
    if (/^\d{4}-\d\d-\d\d$/.test(products)) refreshProducts(products)
    if (!/^\d+\.\d+\.\d+$/.test(version) || !isNewer(version, APP_VERSION) || version === available) return
    available = version
    listeners.forEach(fn => fn())
  } catch { /* Offline: the app keeps working with the installed version. */ } finally {
    checking = false
  }
}

export function startUpdateChecks() {
  check()
  setInterval(check, CHECK_EVERY)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('online', check)
}

// ── Unsaved forms ─────────────────────────────────────────

let unsavedForms = 0

/** Declares a form whose content a reload would lose. */
export function useUnsaved(active: boolean) {
  useEffect(() => {
    if (!active) return
    unsavedForms++
    return () => { unsavedForms-- }
  }, [active])
}
export const hasUnsaved = () => unsavedForms > 0

// ── Installation ──────────────────────────────────────────

function reached(worker: ServiceWorker, states: ServiceWorkerState[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), INSTALL_TIMEOUT)
    const look = () => {
      if (states.includes(worker.state)) { clearTimeout(timer); resolve() }
      else if (worker.state === 'redundant') { clearTimeout(timer); reject(new Error('install failed')) }
    }
    worker.addEventListener('statechange', look)
    look()
  })
}

/** Downloads the new version completely, then switches to it. Rejects, changing nothing, if the download fails. */
export async function installUpdate(): Promise<void> {
  const reg = await navigator.serviceWorker?.getRegistration()
  if (reg) {
    // Kept from the start: a worker that fails at once is already gone from `reg` after update().
    let found = reg.installing ?? reg.waiting
    reg.addEventListener('updatefound', () => { found = reg.installing }, { once: true })
    await reg.update()
    const worker = reg.installing ?? reg.waiting ?? found
    if (worker) {
      await reached(worker, ['installed', 'activating', 'activated'])
      if (hasUnsaved()) throw new Error('unsaved')
      worker.postMessage({ type: 'SKIP_WAITING' })
      await reached(worker, ['activated'])
    }
    // Otherwise another tab already switched: reloading is enough.
  }
  location.reload()
}
