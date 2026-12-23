import { useSyncExternalStore } from 'react'

interface Toast { id: number; text: string; undo?: () => void }
let current: Toast | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function set(t: Toast | null) { current = t; listeners.forEach(fn => fn()) }

export function toast(text: string, undo?: () => void) {
  clearTimeout(timer)
  set({ id: Date.now(), text, undo })
  timer = setTimeout(() => set(null), undo ? 6000 : 2200)
}
export function dismissToast() { clearTimeout(timer); set(null) }
export function useToast() {
  return useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn) }, () => current)
}
