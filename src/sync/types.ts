export const SYNC_TABLES = ['foods', 'recipes', 'mealEntries', 'history', 'weightEntries', 'profile'] as const
export type SyncTable = (typeof SYNC_TABLES)[number]

export interface SyncRow { id: number; updatedAt?: number }
export type Tables = Record<SyncTable, SyncRow[]>
export type Deleted = Record<SyncTable, Record<string, number>>

export interface Snapshot {
  app: 'manger'
  version: 1
  tables: Tables
  deleted: Deleted
}

export function emptyPer<T>(make: () => T): Record<SyncTable, T> {
  return Object.fromEntries(SYNC_TABLES.map(t => [t, make()])) as Record<SyncTable, T>
}
