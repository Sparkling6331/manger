import { T } from '../i18n.ts'
import { SYNC_TABLES, emptyPer, type Deleted, type Snapshot, type SyncRow, type Tables } from './types.ts'

const stamp = (r: SyncRow) => r.updatedAt ?? 0

/** JSON with sorted keys, undefined dropped: equal content gives equal text. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object') {
    return `{${Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, x]) => `${JSON.stringify(k)}:${canonical(x)}`)
      .join(',')}}`
  }
  return JSON.stringify(v) ?? 'null'
}

export function mergeDeleted(a: Deleted, b: Deleted): Deleted {
  const out = emptyPer<Record<string, number>>(() => ({}))
  for (const t of SYNC_TABLES) {
    for (const src of [a[t], b[t]]) {
      for (const [id, ts] of Object.entries(src ?? {})) out[t][id] = Math.max(out[t][id] ?? 0, ts)
    }
  }
  return out
}

/** Rows that were known at the last check and are gone now were deleted on this device. */
export function detectDeletions(tables: Tables, known: Record<string, number[]>, deleted: Deleted, now: number): Deleted {
  const out = mergeDeleted(deleted, emptyPer(() => ({})))
  for (const t of SYNC_TABLES) {
    const present = new Set(tables[t].map(r => r.id))
    for (const id of known[t] ?? []) if (!present.has(id)) out[t][id] = now
  }
  return out
}

/** Most recent edit wins per row; a deletion wins over any edit that is not newer than it. */
export function mergeSnapshots(local: Snapshot, remote: Snapshot): Snapshot {
  const deleted = mergeDeleted(local.deleted, remote.deleted)
  const tables = emptyPer<SyncRow[]>(() => [])
  for (const t of SYNC_TABLES) {
    const rows = new Map(local.tables[t].map(r => [r.id, r]))
    for (const r of remote.tables[t]) {
      const mine = rows.get(r.id)
      if (!mine || stamp(r) >= stamp(mine)) rows.set(r.id, r)
    }
    for (const r of rows.values()) {
      if ((deleted[t][r.id] ?? -1) >= stamp(r)) continue
      delete deleted[t][r.id]
      tables[t].push(r)
    }
    tables[t].sort((a, b) => a.id - b.id)
  }
  return { app: 'manger', version: 1, tables, deleted }
}

/** Untouched seed rows (stamp 0) ship with the app, so they stay out of the file. */
export function forUpload(s: Snapshot): Snapshot {
  const tables = emptyPer<SyncRow[]>(() => [])
  for (const t of SYNC_TABLES) tables[t] = s.tables[t].filter(r => stamp(r) > 0).sort((a, b) => a.id - b.id)
  return { ...s, tables }
}

export function parseSnapshot(text: string): Snapshot {
  let d: Snapshot
  try { d = JSON.parse(text) } catch { throw new Error(T('Le fichier Drive est illisible. Rien n’a été modifié.')) }
  if (d?.app !== 'manger' || !d.tables || !d.deleted) throw new Error(T('Le fichier Drive n’est pas un fichier Manger.'))
  if (d.version !== 1) throw new Error(T('Le fichier Drive vient d’une version plus récente. Recharge l’application.'))
  for (const t of SYNC_TABLES) {
    if (!Array.isArray(d.tables[t]) || !d.tables[t].every(r => Number.isFinite(r?.id))) {
      throw new Error(T('Le fichier Drive est incomplet. Rien n’a été modifié.'))
    }
    d.deleted[t] ??= {}
  }
  return d
}
