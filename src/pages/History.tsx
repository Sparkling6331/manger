import { T } from '../i18n.ts'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db } from '../db'
import { DEFAULT_GOALS, formatDateShort, sumEntries, pct } from '../utils'
import type { HistoryEntry } from '../types'

export default function History() {
  const navigate = useNavigate()
  const profile = useLiveQuery(() => db.profile.get(1))
  const seedHistory = useLiveQuery(() => db.history.orderBy('date').reverse().toArray(), [])
  const allEntries = useLiveQuery(() => db.mealEntries.orderBy('date').toArray(), [])

  const goals = profile?.goals ?? DEFAULT_GOALS

  // Group meal entries by date and compute daily totals
  const liveHistory = (() => {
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
  })()

  // Merge seed history + live history, deduplicate by date (live wins)
  const liveDates = new Set(liveHistory.map(h => h.date))
  const seedFiltered = (seedHistory ?? []).filter(h => !liveDates.has(h.date))
  const merged = [...liveHistory, ...seedFiltered].sort((a, b) => b.date.localeCompare(a.date))

  // Average over the 7 most recent recorded days
  const last7 = merged.slice(0, 7)
  const avg = last7.length >= 2
    ? {
        calories: Math.round(last7.reduce((s, e) => s + e.calories, 0) / last7.length),
        proteins: Math.round(last7.reduce((s, e) => s + e.proteins, 0) / last7.length),
        carbs:    Math.round(last7.reduce((s, e) => s + e.carbs,    0) / last7.length),
        fats:     Math.round(last7.reduce((s, e) => s + e.fats,     0) / last7.length),
      }
    : null

  return (
    <div className="p-4 space-y-4">
      <h1 className="page-title pt-2">{T('Historique')}</h1>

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
              <p className="text-[11px] text-gray-400 flex items-center justify-center gap-1"><i className="w-1.5 h-1.5 rounded-full bg-sky-400" />{T('prot.')}</p>
            </div>
            <div>
              <p className="text-lg font-bold text-gray-800">{avg.carbs}<span className="text-xs font-normal text-gray-400">g</span></p>
              <p className="text-[11px] text-gray-400 flex items-center justify-center gap-1"><i className="w-1.5 h-1.5 rounded-full bg-amber-400" />{T('gluc.')}</p>
            </div>
            <div>
              <p className="text-lg font-bold text-gray-800">{avg.fats}<span className="text-xs font-normal text-gray-400">g</span></p>
              <p className="text-[11px] text-gray-400 flex items-center justify-center gap-1"><i className="w-1.5 h-1.5 rounded-full bg-rose-400" />{T('lip.')}</p>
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
                  className={`h-full rounded-full ${over ? 'bg-orange-400' : 'bg-green-500'}`}
                  style={{ width: `${Math.min(calPct, 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-gray-500">
                <span className="flex items-center gap-1.5"><i className="w-1.5 h-1.5 rounded-full bg-sky-400" />{T('P')} <span className="font-medium text-gray-700">{entry.proteins}g</span></span>
                <span className="flex items-center gap-1.5"><i className="w-1.5 h-1.5 rounded-full bg-amber-400" />{T('G')} <span className="font-medium text-gray-700">{entry.carbs}g</span></span>
                <span className="flex items-center gap-1.5"><i className="w-1.5 h-1.5 rounded-full bg-rose-400" />{T('L')} <span className="font-medium text-gray-700">{entry.fats}g</span></span>
                {entry.notes && <span className="text-gray-400 truncate max-w-24">{entry.notes}</span>}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
