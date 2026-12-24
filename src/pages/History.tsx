import { useMemo, useState } from 'react'
import { T, foodName, locale } from '../i18n.ts'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Flame } from 'lucide-react'
import { db } from '../db'
import { DEFAULT_GOALS, formatDateShort, sumEntries, pct, today, shiftDate } from '../utils'
import type { HistoryEntry } from '../types'

function monthLabel(year: number, month: number) {
  return new Date(year, month, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' })
}

export default function History() {
  const navigate = useNavigate()
  const profile = useLiveQuery(() => db.profile.get(1))
  const seedHistory = useLiveQuery(() => db.history.orderBy('date').reverse().toArray(), [])
  const allEntries = useLiveQuery(() => db.mealEntries.orderBy('date').toArray(), [])

  const goals = profile?.goals ?? DEFAULT_GOALS
  const nowDate = today()
  const [calMonth, setCalMonth] = useState(() => {
    const [y, m] = nowDate.split('-').map(Number)
    return { year: y, month: m - 1 }
  })

  // Group meal entries by date and compute daily totals
  const liveHistory = useMemo(() => {
    if (!allEntries) return []
    const byDate = new Map<string, typeof allEntries>()
    allEntries.forEach(e => {
      if (!byDate.has(e.date)) byDate.set(e.date, [])
      byDate.get(e.date)!.push(e)
    })
    return Array.from(byDate.entries())
      .map(([date, entries]) => {
        const t = sumEntries(entries)
        return { date, ...t, notes: undefined } as HistoryEntry
      })
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [allEntries])

  // Merge seed history + live history, deduplicate by date (live wins)
  const merged = useMemo(() => {
    const liveDates = new Set(liveHistory.map(h => h.date))
    const seedFiltered = (seedHistory ?? []).filter(h => !liveDates.has(h.date))
    return [...liveHistory, ...seedFiltered].sort((a, b) => b.date.localeCompare(a.date))
  }, [liveHistory, seedHistory])

  const byDateMap = useMemo(() => new Map(merged.map(h => [h.date, h])), [merged])

  // Current logging streak (starting from today or yesterday)
  const streak = useMemo(() => {
    let cur = byDateMap.has(nowDate) ? nowDate : shiftDate(nowDate, -1)
    let count = 0
    while (byDateMap.has(cur)) {
      count++
      cur = shiftDate(cur, -1)
    }
    return count
  }, [byDateMap, nowDate])

  // Weekly highlights: days on target + most eaten food in last 7 days
  const last7 = merged.slice(0, 7)
  const onTarget7 = last7.filter(e => e.calories >= goals.calories * 0.7 && e.calories <= goals.calories * 1.05).length
  const starFood = useMemo(() => {
    if (!allEntries?.length) return null
    const cutoff = shiftDate(nowDate, -6)
    const counts = new Map<string, number>()
    for (const e of allEntries) {
      if (e.date >= cutoff) counts.set(e.foodName, (counts.get(e.foodName) ?? 0) + 1)
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
    return top && top[1] >= 2 ? { name: foodName(top[0]), count: top[1] } : null
  }, [allEntries, nowDate])

  // Average over the 7 most recent recorded days
  const avg = last7.length >= 2
    ? {
        calories: Math.round(last7.reduce((s, e) => s + e.calories, 0) / last7.length),
        proteins: Math.round(last7.reduce((s, e) => s + e.proteins, 0) / last7.length),
        carbs:    Math.round(last7.reduce((s, e) => s + e.carbs,    0) / last7.length),
        fats:     Math.round(last7.reduce((s, e) => s + e.fats,     0) / last7.length),
      }
    : null

  // Calendar grid (Monday-first)
  const daysInMonth = new Date(calMonth.year, calMonth.month + 1, 0).getDate()
  const firstDow = (new Date(calMonth.year, calMonth.month, 1).getDay() + 6) % 7
  const shiftMonth = (delta: number) => {
    const d = new Date(calMonth.year, calMonth.month + delta, 1)
    setCalMonth({ year: d.getFullYear(), month: d.getMonth() })
  }
  const weekdays = useMemo(() => {
    // 2024-01-01 is a Monday
    return Array.from({ length: 7 }, (_, i) =>
      new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: 'narrow' })
    )
  }, [])

  return (
    <div className="p-4 space-y-4">
      <h1 className="page-title pt-2">{T('Historique')}</h1>

      {/* Streak & weekly highlights */}
      {merged.length > 0 && (
        <div className="card p-4 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-[140px]">
            <span className="w-11 h-11 rounded-2xl bg-lime text-ink grid place-items-center shrink-0">
              <Flame size={22} />
            </span>
            <div>
              <p className="font-display text-xl font-extrabold text-gray-900 leading-tight tabular-nums">
                {streak === 1 ? T('1 jour') : T('{0} jours', streak)}
              </p>
              <p className="text-xs text-gray-400">{T('Série de suivi')}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            {last7.length > 0 && (
              <span className="px-3 py-1.5 rounded-full bg-green-50 text-green-700">
                {T('{0}/{1} jours dans la cible', onTarget7, last7.length)}
              </span>
            )}
            {starFood && (
              <span className="px-3 py-1.5 rounded-full bg-gray-100 text-gray-700 max-w-48 truncate">
                ⭐ {starFood.name} (×{starFood.count})
              </span>
            )}
          </div>
        </div>
      )}

      {/* Monthly visual calendar (heatmap) */}
      {merged.length > 0 && (
        <div className="card p-4">
          <div className="flex items-center justify-between mb-3">
            <button
              aria-label={T('Mois précédent')}
              onClick={() => shiftMonth(-1)}
              className="p-2 -ml-2 rounded-xl text-gray-500 active:bg-gray-100"
            >
              <ChevronLeft size={18} />
            </button>
            <span className="font-display text-sm font-bold text-gray-800 capitalize">
              {monthLabel(calMonth.year, calMonth.month)}
            </span>
            <button
              aria-label={T('Mois suivant')}
              onClick={() => shiftMonth(1)}
              className="p-2 -mr-2 rounded-xl text-gray-500 active:bg-gray-100"
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
            {weekdays.map((d, i) => (
              <span key={i} className="text-[11px] font-bold text-gray-400 uppercase">{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstDow }, (_, i) => <span key={`pad-${i}`} />)}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const day = i + 1
              const iso = `${calMonth.year}-${String(calMonth.month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
              const entry = byDateMap.get(iso)
              const p = entry ? pct(entry.calories, goals.calories) : 0
              const tone = !entry
                ? 'bg-gray-50 text-gray-400'
                : p > 105
                  ? 'bg-[#ff9b77]/30 text-gray-800 font-bold'
                  : p >= 70
                    ? 'bg-green-500 text-white font-bold'
                    : 'bg-green-100 text-green-700 font-semibold'
              const isToday = iso === nowDate
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => navigate('/', { state: { date: iso } })}
                  aria-label={entry ? T('{0} : {1} kcal', formatDateShort(iso), Math.round(entry.calories)) : formatDateShort(iso)}
                  className={`h-9 rounded-xl text-xs tabular-nums transition-transform active:scale-90 ${tone} ${isToday ? 'ring-2 ring-accent' : ''}`}
                >
                  {day}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {avg && (
        <div className="card p-4">
          <p className="section-label mb-3">{T('Moyenne · {0} derniers jours', last7.length)}</p>
          <div className="grid grid-cols-4 text-center">
            <div>
              <p className="text-lg font-bold text-green-600">{avg.calories}</p>
              <p className="text-[11px] text-gray-400">{T('kcal')}</p>
            </div>
            <div>
              <p className="text-lg font-bold text-gray-800">{avg.proteins}<span className="text-xs font-normal text-gray-400">g</span></p>
              <p className="text-[11px] text-gray-400 flex items-center justify-center gap-1"><i className="w-2 h-2 rounded-full bg-[#9b8cf5]" />{T('prot.')}</p>
            </div>
            <div>
              <p className="text-lg font-bold text-gray-800">{avg.carbs}<span className="text-xs font-normal text-gray-400">g</span></p>
              <p className="text-[11px] text-gray-400 flex items-center justify-center gap-1"><i className="w-2 h-2 rounded-full bg-[#e8b44c]" />{T('gluc.')}</p>
            </div>
            <div>
              <p className="text-lg font-bold text-gray-800">{avg.fats}<span className="text-xs font-normal text-gray-400">g</span></p>
              <p className="text-[11px] text-gray-400 flex items-center justify-center gap-1"><i className="w-2 h-2 rounded-full bg-[#4eb8d1]" />{T('lip.')}</p>
            </div>
          </div>
        </div>
      )}

      {merged.length === 0 && (
        <div className="text-center py-16 text-gray-400">
          <p className="text-4xl mb-2">📋</p>
          <p>{T('Aucune entrée pour l\'instant.')}</p>
          <p className="text-sm">{T('Commence à saisir tes repas dans l\'onglet Aujourd\'hui.')}</p>
        </div>
      )}

      <div className="space-y-2">
        {merged.map(entry => {
          const calPct = pct(entry.calories, goals.calories)
          const over = calPct > 100
          return (
            <button key={entry.date} onClick={() => navigate('/', { state: { date: entry.date } })} className="card p-4 w-full text-left active:bg-gray-50 transition-colors">
              <div className="flex items-center justify-between mb-3">
                <span className="font-semibold text-gray-700 capitalize">
                  {formatDateShort(entry.date)}
                </span>
                <span className={`text-sm font-bold ${over ? 'text-orange-500' : 'text-green-600'}`}>
                  {Math.round(entry.calories)} {T('kcal')}
                  <span className="text-xs font-normal text-gray-400 ml-1">/ {goals.calories}</span>
                </span>
              </div>
              {/* Calories bar */}
              <div className="w-full bg-gray-100 rounded-full h-1.5 mb-3">
                <div
                  className={`h-full rounded-full ${over ? 'bg-[#ff9b77]' : 'bg-green-500'}`}
                  style={{ width: `${Math.min(calPct, 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-gray-500">
                <span className="flex items-center gap-1.5"><i className="w-2 h-2 rounded-full bg-[#9b8cf5]" />{T('P')} <span className="font-medium text-gray-700">{entry.proteins}g</span></span>
                <span className="flex items-center gap-1.5"><i className="w-2 h-2 rounded-full bg-[#e8b44c]" />{T('G')} <span className="font-medium text-gray-700">{entry.carbs}g</span></span>
                <span className="flex items-center gap-1.5"><i className="w-2 h-2 rounded-full bg-[#4eb8d1]" />{T('L')} <span className="font-medium text-gray-700">{entry.fats}g</span></span>
                {entry.notes && <span className="text-gray-400 truncate max-w-24">{entry.notes}</span>}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
