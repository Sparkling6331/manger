import { T } from '../i18n.ts'
import { pct } from '../utils'

interface Props {
  proteins: number
  fats: number
  carbs: number
  calories: number
  goals: { proteins: number; fats: number; carbs: number; calories: number }
}

const SIZE = 132
const STROKE = 12
const OVER = '#ff9b77'

function CalorieRing({ calories, goal }: { calories: number; goal: number }) {
  const p = Math.min(pct(calories, goal), 100)
  const over = calories > goal
  const r = (SIZE - STROKE) / 2
  const c = 2 * Math.PI * r
  const remaining = Math.round(goal - calories)

  return (
    <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
      <svg width={SIZE} height={SIZE} className="-rotate-90" aria-hidden>
        <circle cx={SIZE / 2} cy={SIZE / 2} r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={STROKE} />
        {p > 0 && (
          <circle
            cx={SIZE / 2} cy={SIZE / 2} r={r}
            fill="none" stroke={over ? OVER : '#ddfa76'} strokeWidth={STROKE}
            strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)}
            style={{ transition: 'stroke-dashoffset 0.6s cubic-bezier(0.4, 0, 0.2, 1)' }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
        <span className="font-display text-[34px] font-extrabold leading-none tracking-tight tabular-nums">{Math.abs(remaining)}</span>
        <span className="text-xs font-semibold text-white/85 mt-1">{remaining >= 0 ? T('kcal restantes') : T('kcal en trop')}</span>
      </div>
    </div>
  )
}

function MacroBar({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 mb-1.5 text-[13px] font-bold text-white">
        <span>{label}</span>
        <span className="tabular-nums whitespace-nowrap">{Math.round(value)}<span className="text-white/75 font-semibold"> / {goal} g</span></span>
      </div>
      <div className="h-2 rounded-full bg-white/14 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${Math.min(pct(value, goal), 100)}%`, backgroundColor: value > goal ? OVER : color }}
        />
      </div>
    </div>
  )
}

export default function MacroProgress({ proteins, fats, carbs, calories, goals }: Props) {
  return (
    <div className="flex items-center gap-5">
      <CalorieRing calories={calories} goal={goals.calories} />
      <div className="flex-1 space-y-3 min-w-0">
        <MacroBar label={T('Protéines')} value={proteins} goal={goals.proteins} color="#bcb1fc" />
        <MacroBar label={T('Glucides')} value={carbs} goal={goals.carbs} color="#ffd887" />
        <MacroBar label={T('Lipides')} value={fats} goal={goals.fats} color="#8fd8ea" />
      </div>
    </div>
  )
}
