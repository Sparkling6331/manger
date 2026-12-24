import { T } from '../i18n.ts'
import { resetGuide } from '../guide'
import { useSyncExternalStore } from 'react'
import Dexie from 'dexie'
import { db, fromSync, onLocalChange } from '../db'
import * as drive from './drive'
import { canonical, detectDeletions, forUpload, mergeSnapshots, parseSnapshot } from './merge'
import { seedTables } from './identity'
import { SYNC_TABLES, emptyPer, type Deleted, type Snapshot, type SyncRow, type Tables } from './types'

export type SyncStatus = 'off' | 'syncing' | 'ok' | 'offline' | 'reauth' | 'error'
export const needsAction = (s: SyncStatus) => s === 'off' || s === 'reauth' || s === 'error'
export interface SyncState { status: SyncStatus; pending: boolean; lastSync: number | null; message?: string; otherAccount?: string }

const PENDING = 'manger.pending'
const LAST = 'manger.lastSync'
const POLL_MS = 20000

let state: SyncState = {
  status: 'off',
  pending: localStorage.getItem(PENDING) === '1',
  lastSync: Number(localStorage.getItem(LAST)) || null,
}
const listeners = new Set<() => void>()
function setState(patch: Partial<SyncState>) {
  state = { ...state, message: undefined, otherAccount: undefined, ...patch }
  listeners.forEach(fn => fn())
}
export function useSync(): SyncState {
  return useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn) }, () => state)
}

const tables = SYNC_TABLES.map(t => db.table(t))

/** Merges `remote` into the local database in one transaction and returns the merged content. */
async function mergeLocal(remote: Snapshot | null): Promise<Snapshot> {
  return db.transaction('rw', [...tables, db.syncMeta], async () => {
    fromSync.add(Dexie.currentTransaction)
    const local = {} as Tables
    for (const t of SYNC_TABLES) local[t] = await db.table(t).toArray()
    const known = (await db.syncMeta.get('known'))?.value as Record<string, number[]> | undefined
    const stored = (await db.syncMeta.get('deleted'))?.value as Deleted | undefined
    const deleted = detectDeletions(local, known ?? {}, stored ?? emptyPer(() => ({})), Date.now())
    let merged: Snapshot = { app: 'manger', version: 1, tables: local, deleted }

    if (remote) {
      merged = mergeSnapshots(merged, remote)
      for (const t of SYNC_TABLES) {
        const before = new Map(local[t].map(r => [r.id, canonical(r)]))
        const changed: SyncRow[] = merged.tables[t].filter(r => before.get(r.id) !== canonical(r))
        const kept = new Set(merged.tables[t].map(r => r.id))
        const gone = local[t].filter(r => !kept.has(r.id)).map(r => r.id)
        await db.table(t).bulkDelete([...gone, ...changed.filter(r => before.has(r.id)).map(r => r.id)])
        await db.table(t).bulkAdd(changed)
      }
    }
    await db.syncMeta.put({ key: 'known', value: Object.fromEntries(SYNC_TABLES.map(t => [t, merged.tables[t].map(r => r.id)])) })
    await db.syncMeta.put({ key: 'deleted', value: merged.deleted })
    return merged
  })
}

/** Adds what a backup has and this device lacks. Newer edits and deletions made since then are kept. */
export async function mergeBackup(tables: Tables): Promise<void> {
  await mergeLocal({ app: 'manger', version: 1, tables, deleted: emptyPer(() => ({})) })
  edits++
  localStorage.setItem(PENDING, '1')
  setState({ status: state.status, pending: true })
  schedule()
}

let fileId: string | null = null
let lastRev: string | null = null
let edits = 0
let running: Promise<void> | null = null

async function exchange(): Promise<void> {
  await drive.checkAccount()
  const editsAtStart = edits
  let extras: string[] = []
  if (!fileId) {
    const found = await drive.findFiles()
    fileId = found[0] ?? null
    extras = found.slice(1)
    lastRev = null
    if (!fileId) {
      const created = await drive.create(forUpload(await mergeLocal(null)))
      fileId = created.id
      lastRev = created.rev
      return settle(editsAtStart)
    }
  }
  for (const id of extras) await mergeLocal(parseSnapshot(await drive.download(id)))

  for (let attempt = 0; attempt < 5; attempt++) {
    const rev = await drive.revision(fileId)
    if (rev === lastRev && !state.pending) return settle(editsAtStart)
    const remote = parseSnapshot(await drive.download(fileId))
    const merged = forUpload(await mergeLocal(remote))
    if (canonical(merged) === canonical(forUpload(remote))) {
      lastRev = rev
      return settle(editsAtStart)
    }
    // Another device wrote in the meantime: start again from its version.
    if (await drive.revision(fileId) !== rev) continue
    lastRev = await drive.update(fileId, merged)
    return settle(editsAtStart)
  }
  throw new Error(T('Un autre appareil écrit en même temps. Nouvel essai dans un instant.'))
}

function settle(editsAtStart: number) {
  const pending = edits !== editsAtStart
  localStorage.setItem(PENDING, pending ? '1' : '0')
  localStorage.setItem(LAST, String(Date.now()))
  setState({ status: 'ok', pending, lastSync: Date.now() })
  if (pending) schedule()
}

const RENEW_PAUSE = 10 * 60_000
const RENEW_TIMEOUT = 15_000
let renewing: Promise<void> | null = null
let lastRenewal = 0

/**
 * Google ends an access after one hour. As in Scores, ask for a new one without waiting for a tap:
 * the Google window closes by itself when the browser lets it open, otherwise "Reconnecter" shows.
 */
function renew(): Promise<void> {
  if (renewing) return renewing
  if (document.visibilityState !== 'visible' || Date.now() - lastRenewal < RENEW_PAUSE) {
    drive.preloadGoogle().catch(() => {})
    setState({ status: 'reauth' })
    return Promise.resolve()
  }
  lastRenewal = Date.now()
  setState({ status: 'syncing' })
  // After the delay the button shows, but an answer that comes later is still used at the next check.
  const late = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), RENEW_TIMEOUT))
  renewing = Promise.race([drive.signIn(), late])
    .then(() => { lastRenewal = 0; renewing = null; return syncNow() })
    .catch(() => { renewing = null; setState({ status: drive.isLinked() ? 'reauth' : 'off' }) })
  return renewing
}

export function syncNow(): Promise<void> {
  if (!drive.isLinked()) { setState({ status: 'off' }); return Promise.resolve() }
  if (running) return running
  if (state.otherAccount) return Promise.resolve() // waits for the choice made in SyncCard
  if (!navigator.onLine) { setState({ status: 'offline' }); return Promise.resolve() }
  if (!drive.hasToken()) return renew()
  // A quiet check should not make the indicator blink every few seconds.
  if (state.pending || state.status !== 'ok') setState({ status: 'syncing' })
  running = exchange()
    .catch(e => {
      fileId = null
      if (!drive.isLinked()) setState({ status: 'off' })
      else if (e instanceof drive.OtherAccount) setState({ status: 'reauth', otherAccount: e.email })
      else if (e instanceof drive.AuthError) { running = null; return renew() }
      else if (!navigator.onLine || e instanceof TypeError || e?.name === 'TimeoutError') setState({ status: 'offline' })
      else setState({ status: 'error', message: e instanceof Error ? e.message : T('Synchronisation impossible.') })
    })
    .finally(() => { running = null })
  return running
}

let timer: ReturnType<typeof setTimeout> | undefined
function schedule() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    // Date deletions when they happen, even while offline.
    mergeLocal(null).catch(console.error)
    syncNow()
  }, 1200)
}

/** Must be called straight from a tap, or the browser blocks the Google window. */
export async function connect(): Promise<void> {
  try {
    await drive.signIn()
    lastRenewal = 0
    if (state.otherAccount) setState({})
    await syncNow()
  } catch (e) {
    setState({ status: drive.isLinked() ? 'reauth' : 'off', message: e instanceof Error ? e.message : T('Connexion impossible.') })
  }
}

export function disconnect() {
  drive.unlink()
  fileId = null
  lastRev = null
  setState({ status: 'off' })
}

/** Back to a new installation. Nothing is deleted in Google Drive. */
async function clearDevice(): Promise<void> {
  clearTimeout(timer)
  await db.transaction('rw', [...tables, db.syncMeta], async () => {
    fromSync.add(Dexie.currentTransaction)
    await db.syncMeta.clear()
    const seed = seedTables()
    for (const t of SYNC_TABLES) {
      await db.table(t).clear()
      await db.table(t).bulkPut(seed[t])
    }
  })
  fileId = null
  lastRev = null
  localStorage.removeItem(PENDING)
  localStorage.removeItem(LAST)
  setState({ status: 'off', pending: false, lastSync: null })
}

export async function eraseDevice(): Promise<void> {
  drive.unlink()
  await running?.catch(() => {})
  drive.setOwner(null)
  await clearDevice()
  resetGuide()
}

/** Replaces what is on this device with the data of the account that just signed in. */
export async function openOtherAccount(email: string): Promise<void> {
  await clearDevice()
  drive.setOwner(email)
  await syncNow()
}

/** Forgets the account that just signed in. The data on this device does not change. */
export function refuseOtherAccount(): void {
  drive.unlink()
  setState({ status: 'off' })
}

/** Until 2.9.0 a first profile was saved without a date, so it never reached Google Drive. The lowest date lets any other version win. */
async function dateProfile() {
  const profile = await db.profile.get(1)
  if (profile && (profile as { updatedAt?: number }).updatedAt === undefined) await db.table('profile').update(1, { updatedAt: 1 })
}

export function startSync() {
  dateProfile().catch(() => {})
  onLocalChange(() => {
    edits++
    localStorage.setItem(PENDING, '1')
    if (!state.pending) setState({ status: state.status, message: state.message, pending: true })
    schedule()
  })
  mergeLocal(null).then(syncNow).catch(console.error)
  const wake = () => { if (document.visibilityState === 'visible') syncNow() }
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('online', wake)
  window.addEventListener('offline', () => { if (drive.isLinked()) setState({ status: 'offline' }) })
  setInterval(wake, POLL_MS)
}
