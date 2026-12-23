import type { MealEntry, MealType } from './types'

export interface Habit { last: MealEntry; score: number }

export const habitKey = (e: { foodName: string; baseUnit: number; portionLabel?: string }) =>
  `${e.foodName}|${e.baseUnit}|${e.portionLabel ?? ''}`

/** Foods eaten often and recently come first, above all those eaten at this same meal. */
export function rankHabits(entries: MealEntry[], meal: MealType | undefined, today: string): Habit[] {
  const habits = new Map<string, Habit>()
  for (const e of entries) {
    const days = Math.max(0, (Date.parse(today) - Date.parse(e.date)) / 864e5)
    const weight = Math.exp(-days / 21) * (!meal || e.meal === meal ? 1 : 0.2)
    const h = habits.get(habitKey(e))
    if (!h) habits.set(habitKey(e), { last: e, score: weight })
    else {
      h.score += weight
      const newer = e.date > h.last.date || (e.date === h.last.date && e.id! > h.last.id!)
      const sameMeal = Number(e.meal === meal) - Number(h.last.meal === meal)
      if (sameMeal > 0 || (sameMeal === 0 && newer)) h.last = e
    }
  }
  return [...habits.values()].sort((a, b) => b.score - a.score)
}
