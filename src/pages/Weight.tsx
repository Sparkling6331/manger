import { T, locale } from '../i18n.ts'
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Trash2, X } from 'lucide-react'
import { db } from '../db'
import SheetHint from '../components/SheetHint'
import { signal } from '../guide'
import { today, formatDateShort, isExample, vibrate } from '../utils'
import { toast } from '../toast'
import { chime, confetti } from '../fx'
import type { WeightEntry } from '../types'

// ── helpers ────────────────────────────────────────────────

function formatEntryDate(dateStr: string) {
  const d = new Date(dateStr + 'T12:00:00')
  const opts: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
  }
  return d.toLocaleDateString(locale, opts)
}

// Smooth cubic bezier path through a list of [x, y] points
function smoothPath(pts: [number, number][]) {
  if (pts.length < 2) return ''
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = pts[i - 1]
    const [cx, cy] = pts[i]
    const mx = ((px + cx) / 2).toFixed(1)
    d += ` C ${mx} ${py.toFixed(1)}, ${mx} ${cy.toFixed(1)}, ${cx.toFixed(1)} ${cy.toFixed(1)}`
  }
  return d
}

// ── chart ──────────────────────────────────────────────────

interface ChartProps {
  entries: { date: string; weight: number }[]
  targetWeight?: number
}

function WeightChart({ entries, targetWeight }: ChartProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  if (entries.length < 2) return null

  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date))
  const weights = sorted.map(e => e.weight)

  const allValues = targetWeight ? [...weights, targetWeight] : weights
  const rawMin = Math.min(...allValues)
  const rawMax = Math.max(...allValues)
  const spread = rawMax - rawMin || 2
  const yMin = rawMin - spread * 0.18
  const yMax = rawMax + spread * 0.22

  const W = 320, H = 154
  const PL = 38, PR = 12, PT = 22, PB = 28

  const cx = (i: number) => PL + (i / (sorted.length - 1)) * (W - PL - PR)
  const cy = (w: number) => PT + (1 - (w - yMin) / (yMax - yMin)) * (H - PT - PB)

  const pts = sorted.map((e, i) => [cx(i), cy(e.weight)] as [number, number])
  const line = smoothPath(pts)
  const bottomY = H - PB
  const area = `${line} L ${pts[pts.length - 1][0].toFixed(1)} ${bottomY} L ${pts[0][0].toFixed(1)} ${bottomY} Z`

  // 7-day rolling average trend (calms daily fluctuations when >= 4 entries exist)
  const trendPts: [number, number][] = sorted.length >= 4
    ? sorted.map((e, i) => {
        const curMs = Date.parse(e.date + 'T12:00:00Z')
        const win = sorted.filter((o, j) => j <= i && curMs - Date.parse(o.date + 'T12:00:00Z') <= 6 * 864e5)
        const avg = win.reduce((s, o) => s + o.weight, 0) / win.length
        return [cx(i), cy(avg)] as [number, number]
      })
    : []
  const trendLine = smoothPath(trendPts)

  // Grid: 4 evenly spaced weight values
  const gridSteps = 4
  const gridVals = Array.from({ length: gridSteps + 1 }, (_, i) =>
    yMin + (i / gridSteps) * (yMax - yMin)
  )

  // X-axis labels: first (with year), year-change boundaries, last
  const xLabels: { i: number; text: string; anchor: 'start' | 'middle' | 'end' }[] = []
  sorted.forEach((e, i) => {
    const year = e.date.slice(0, 4)
    const prevYear = i > 0 ? sorted[i - 1].date.slice(0, 4) : null
    if (i === 0) {
      xLabels.push({ i, text: `${formatDateShort(e.date)} ${year}`, anchor: 'start' })
    } else if (i === sorted.length - 1) {
      const firstYear = sorted[0].date.slice(0, 4)
      const text = year !== firstYear
        ? `${formatDateShort(e.date)} ${year}`
        : formatDateShort(e.date)
      xLabels.push({ i, text, anchor: 'end' })
    } else if (prevYear && year !== prevYear) {
      const pos = i / (sorted.length - 1)
      if (pos > 0.15 && pos < 0.85) {
        xLabels.push({ i, text: year, anchor: 'middle' })
      }
    }
  })

  const focusIdx = selectedIdx !== null && selectedIdx < sorted.length ? selectedIdx : sorted.length - 1
  const focusPt = pts[focusIdx]
  const focusEntry = sorted[focusIdx]
  const prevEntry = focusIdx > 0 ? sorted[focusIdx - 1] : null
  const delta = prevEntry ? (focusEntry.weight - prevEntry.weight).toFixed(1) : null

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-gray-400">
        <span>
          <strong className="text-gray-700 font-semibold">{formatEntryDate(focusEntry.date)}</strong>
          {' · '}<strong className="text-green-600">{focusEntry.weight} kg</strong>
          {delta !== null && (
            <span className={`ml-1.5 font-semibold ${parseFloat(delta) <= 0 ? 'text-green-600' : 'text-orange-500'}`}>
              ({parseFloat(delta) > 0 ? '+' : ''}{delta} kg)
            </span>
          )}
        </span>
        {trendPts.length >= 2 && (
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block w-4 border-t-2 border-dashed border-[#bcb1fc]" />
            {T('Tendance 7 j')}
          </span>
        )}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: 'auto' }}>
        <defs>
          <linearGradient id="wGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor="var(--color-green-500)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--color-green-500)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Grid lines */}
        {gridVals.map((w, i) => (
          <g key={i}>
            <line x1={PL} x2={W - PR} y1={cy(w)} y2={cy(w)} stroke="var(--color-gray-200)" strokeWidth="1" />
            <text x={PL - 4} y={cy(w) + 3.5} textAnchor="end" fontSize="8.5" fill="var(--color-gray-400)">
              {w.toFixed(1)}
            </text>
          </g>
        ))}

        {/* Goal line */}
        {targetWeight !== undefined && targetWeight >= yMin && targetWeight <= yMax && (
          <g>
            <line
              x1={PL} x2={W - PR} y1={cy(targetWeight)} y2={cy(targetWeight)}
              stroke="#fb923c" strokeWidth="1.5" strokeDasharray="5 3" opacity="0.85"
            />
            <text x={PL + 4} y={cy(targetWeight) - 4} fontSize="8" fill="#fb923c">
              {T('objectif')}
            </text>
          </g>
        )}

        {/* Area fill */}
        <path d={area} fill="url(#wGrad)" />

        {/* Curve */}
        <path d={line} fill="none" stroke="var(--color-green-500)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

        {/* 7-day trend */}
        {trendLine && (
          <path d={trendLine} fill="none" stroke="#9b8cf5" strokeWidth="2" strokeDasharray="4 3" strokeLinecap="round" />
        )}

        {/* Interactive dots */}
        {pts.map(([dx, dy], i) => {
          const active = i === focusIdx
          return (
            <g
              key={i}
              role="button"
              tabIndex={0}
              aria-label={`${formatEntryDate(sorted[i].date)} : ${sorted[i].weight} kg`}
              onClick={() => { vibrate(10); setSelectedIdx(i) }}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedIdx(i) } }}
              className="cursor-pointer"
            >
              <circle cx={dx} cy={dy} r="11" fill="transparent" />
              <circle
                cx={dx} cy={dy}
                r={active ? 5 : 3.5}
                fill={active ? 'var(--color-green-500)' : 'var(--color-card)'}
                stroke="var(--color-green-500)"
                strokeWidth="2"
              />
            </g>
          )
        })}

        {/* Focused value callout */}
        <text
          x={focusPt[0]} y={focusPt[1] - 10}
          textAnchor={focusPt[0] > W * 0.72 ? 'end' : focusPt[0] < W * 0.25 ? 'start' : 'middle'}
          fontSize="11" fontWeight="700" fill="var(--color-green-600)"
        >
          {focusEntry.weight} kg
        </text>

        {/* X-axis labels */}
        {xLabels.map(({ i, text, anchor }) => (
          <text key={i} x={cx(i)} y={H - 4} textAnchor={anchor} fontSize="9" fill="var(--color-gray-400)">
            {text}
          </text>
        ))}
      </svg>
    </div>
  )
}

// ── page ───────────────────────────────────────────────────

export default function Weight() {
  const [showAdd, setShowAdd] = useState(false)
  const [editing, setEditing] = useState<WeightEntry | null>(null)
  useEffect(() => signal(showAdd ? 'weigh-open' : 'weigh-closed'), [showAdd])
  const [weightInput, setWeightInput] = useState('')
  const [dateInput, setDateInput] = useState(today)

  const entries = useLiveQuery(() => db.weightEntries.orderBy('date').reverse().toArray(), [])
  const stored = useLiveQuery(() => db.profile.get(1))
  const profile = isExample(stored) ? undefined : stored

  const sorted = [...(entries ?? [])].sort((a, b) => a.date.localeCompare(b.date))
  const first = sorted[0]
  const latest = sorted[sorted.length - 1]
  const prev = sorted[sorted.length - 2]
  const diff = latest && prev ? (latest.weight - prev.weight).toFixed(1) : null

  // Progress bar from first recorded weight toward target weight
  const goalProgress = (() => {
    if (!first || !latest || !profile?.targetWeight) return null
    const totalSpan = first.weight - profile.targetWeight
    if (Math.abs(totalSpan) < 0.2) return null
    const done = first.weight - latest.weight
    const ratio = totalSpan > 0 ? done / totalSpan : -done / -totalSpan
    return Math.max(0, Math.min(100, Math.round(ratio * 100)))
  })()

  function openAdd() {
    setEditing(null)
    setWeightInput(latest ? String(latest.weight) : '')
    setDateInput(today())
    setShowAdd(true)
  }

  function openEdit(entry: WeightEntry) {
    setEditing(entry)
    setWeightInput(String(entry.weight))
    setDateInput(entry.date)
    setShowAdd(true)
  }

  async function handleSave() {
    const w = parseFloat(weightInput)
    if (!w || w < 20 || w > 300) return
    const d = dateInput || today()
    if (editing?.id) {
      await db.weightEntries.update(editing.id, { date: d, weight: w })
      vibrate()
      chime('pop')
    } else {
      await db.weightEntries.add({ date: d, weight: w })
      signal('weigh-saved')
      const hitGoal = profile?.targetWeight && (
        (latest && latest.weight > profile.targetWeight && w <= profile.targetWeight) ||
        (latest && latest.weight < profile.targetWeight && w >= profile.targetWeight)
      )
      if (hitGoal) {
        chime('goal')
        confetti(64)
        toast(T('Bravo ! Poids objectif atteint !'))
      } else {
        vibrate()
        chime('pop')
      }
    }
    if (profile && (!latest || d >= latest.date)) await db.profile.update(1, { currentWeight: w })
    setWeightInput('')
    setEditing(null)
    setShowAdd(false)
  }

  async function handleDelete(entry: WeightEntry) {
    if (!entry.id) return
    await db.weightEntries.delete(entry.id)
    setEditing(null)
    setShowAdd(false)
    vibrate()
    toast(T('Relevé supprimé'), () => db.weightEntries.add({ ...entry, updatedAt: undefined }))
  }

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between pt-2">
        <h1 className="page-title">{T('Poids')}</h1>
        <button
          data-guide="weigh"
          onClick={openAdd}
          className="flex items-center gap-1.5 bg-accent text-on-accent text-sm font-semibold px-4 py-2.5 rounded-2xl"
        >
          <Plus size={16} /> {T('Peser')}
        </button>
      </div>

      {/* Summary */}
      {latest && (
        <div className="card p-4 space-y-2.5">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-sm text-gray-400">{T('Dernier relevé')}</p>
              <p className="text-3xl font-bold text-gray-800 tabular-nums">
                {latest.weight} <span className="text-lg font-normal text-gray-400">kg</span>
              </p>
            </div>
            {diff !== null && (
              <p className={`text-sm font-semibold tabular-nums ${parseFloat(diff) <= 0 ? 'text-green-600' : 'text-orange-500'}`}>
                {parseFloat(diff) > 0 ? '+' : ''}{diff} kg
              </p>
            )}
          </div>
          {profile?.targetWeight && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-gray-400">
                <span>
                  {T('Objectif : {0} kg', profile.targetWeight)}
                  {' · '}{T('Reste : {0} kg', (latest.weight - profile.targetWeight).toFixed(1))}
                </span>
                {goalProgress !== null && (
                  <span className="font-bold text-green-600 tabular-nums">{goalProgress}%</span>
                )}
              </div>
              {goalProgress !== null && (
                <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-green-500 transition-all duration-500"
                    style={{ width: `${goalProgress}%` }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Chart */}
      {sorted.length >= 2 && (
        <div className="card p-4">
          <p className="text-sm font-semibold text-gray-600 mb-2">{T('Évolution')}</p>
          <WeightChart entries={sorted} targetWeight={profile?.targetWeight} />
        </div>
      )}

      {/* List */}
      <div className="card overflow-hidden">
        {(entries ?? []).length === 0 && (
          <p className="text-center text-sm text-gray-400 py-8">{T('Aucun relevé pour l\'instant.')}</p>
        )}
        {(entries ?? []).map(e => (
          <button
            key={e.id}
            type="button"
            onClick={() => openEdit(e)}
            className="w-full flex items-center justify-between px-4 py-3.5 border-b border-gray-50 last:border-0 text-left active:bg-gray-50 transition-colors"
          >
            <span className="text-sm text-gray-500">{formatEntryDate(e.date)}</span>
            <span className="font-semibold text-gray-800 tabular-nums">{e.weight} kg</span>
          </button>
        ))}
      </div>

      {/* Add / Edit sheet */}
      {showAdd && (
        <>
          <div className="backdrop" onClick={() => setShowAdd(false)} />
          <div className="sheet sm:max-w-xs">
            <div className="drag-handle">
              <div className="w-9 h-1 bg-gray-200 rounded-full" />
            </div>
            <SheetHint />
            <div className="flex justify-between items-center px-4 py-4 border-b border-gray-100">
              <h2 className="font-semibold text-gray-800">
                {editing ? T('Modifier le relevé') : T('Ajouter un relevé')}
              </h2>
              <button aria-label={T('Fermer')} onClick={() => setShowAdd(false)} className="p-2 -mr-2 text-gray-400 active:bg-gray-100 rounded-xl">
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
              <div className="flex items-center justify-center gap-4">
                <input
                  autoFocus
                  aria-label={T('Poids')}
                  onFocus={e => e.target.select()}
                  type="number"
                  inputMode="decimal"
                  placeholder="0.0"
                  className="w-36 border-2 border-gray-200 focus:border-green-400 rounded-2xl px-4 py-4 text-4xl font-bold text-center outline-none transition-colors"
                  value={weightInput}
                  onChange={e => setWeightInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSave()}
                />
                <span className="text-gray-400 text-lg font-medium">kg</span>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{T('Date')}</label>
                <input
                  type="date"
                  className="field"
                  value={dateInput}
                  onChange={e => setDateInput(e.target.value)}
                />
              </div>
              {editing && (
                <button
                  type="button"
                  onClick={() => handleDelete(editing)}
                  className="w-full flex items-center justify-center gap-2 py-2 text-sm font-semibold text-red-500"
                >
                  <Trash2 size={16} /> {T('Supprimer')}
                </button>
              )}
              <button onClick={handleSave} className="btn-primary w-full">{T('Enregistrer')}</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
