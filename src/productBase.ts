import { useEffect, useSyncExternalStore } from 'react'
import { parseBase, type ProductBase } from './foodSearch'
import { lang } from './i18n.ts'

// The products live in their own cache, apart from the app files, so that a monthly
// refresh reaches the device in the background without a new version of the app.
// Each language has its own: the products sold where it is spoken, named in that language.
const CACHE = 'manger-products'
const FILE = `${import.meta.env.BASE_URL}products${lang === 'fr' ? '' : `-${lang}`}.txt`

type State = ProductBase | 'loading' | 'failed'

let state: State = 'loading'
let wanted = false
let stored: Promise<string | null> | undefined
const listeners = new Set<() => void>()
const set = (s: State) => { state = s; listeners.forEach(fn => fn()) }

const dateOf = (text: string) => /^\d{4}-\d{2}-\d{2}(?=\n)/.exec(text)?.[0]

const readStored = async () => {
  const res = await (await caches.open(CACHE)).match(FILE)
  return res ? res.text() : null
}

async function download(date: string): Promise<string> {
  const res = await fetch(`${FILE}?v=${date}`, { cache: 'no-store' })
  if (!res.ok) throw new Error(String(res.status))
  const text = await res.text()
  // A cut or wrong answer must never replace a good base.
  if (!dateOf(text) || !text.endsWith('\n') || text.length < 10_000) {
    retryAt = Date.now() + RETRY_DELAY
    throw new Error('Unexpected product file')
  }
  const cache = await caches.open(CACHE)
  await cache.put(FILE, new Response(text)).catch(() => { /* No space left: used for this session only. */ })
  // Only the language in use is worth its place on the device.
  for (const old of await cache.keys()) if (new URL(old.url).pathname !== FILE) await cache.delete(old)
  return text
}

let refreshing = false
let retryAt = 0
const RETRY_DELAY = 15 * 60_000
/** Called with the date of the base on the site: fetches it when the device has none or an older one. */
export async function refreshProducts(date: string) {
  if (refreshing || Date.now() < retryAt) return
  refreshing = true
  try {
    stored ??= readStored()
    const text = await stored.catch(() => null)
    if (text && dateOf(text)! >= date) return
    const fresh = await download(date)
    stored = Promise.resolve(fresh)
    if (wanted) set(parseBase(fresh))
  } catch {
    if (wanted && typeof state === 'string') set('failed')
  } finally {
    refreshing = false
  }
}

/** Reads the base only when a screen needs it. */
async function load() {
  if (wanted) return
  wanted = true
  stored ??= readStored()
  const text = await stored.catch(() => null)
  if (text) set(parseBase(text))
  else if (!refreshing) refreshProducts('first')
}

export function useProductBase(): State {
  useEffect(() => { load() }, [])
  return useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn) }, () => state)
}
