import { useEffect, useRef, useState } from 'react'
import { T } from '../i18n.ts'
import { pct } from '../utils'
import { celebrateOnce } from '../fx'

interface Props {
  date: string
  proteins: number
  fats: number
  carbs: number
  calories: number
  goals: { proteins: number; fats: number; carbs: number; calories: number }
}

const SIZE = 132
const STROKE = 12
const OVER = '#ff9b77'

/** Smoothly animates a number when it changes (skips animation under reduced motion). */
function useAnimatedNumber(target: number) {
  const [shown, setShown] = useState(target)
  const prevRef = useRef(target)

  useEffect(() => {
    const from = prevRef.current
    prevRef.current = target
    if (from === target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(target)
      return
    }
    const start = performance.now()
    const duration = 420
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - t) ** 3
      setShown(Math.round(from + (target - from) * eased))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target])

  return shown
}

/** Playful mini SVG companion echoing Scores' expressive faces, always encouraging. */
function Companion({ mood }: { mood: 'fresh' | 'star' | 'steady' | 'cozy' }) {
  const fill = mood === 'star' ? '#ddfa76' : mood === 'cozy' ? '#ffd887' : mood === 'steady' ? '#a5dacf' : '#bcb1fc'
  return (
    <svg width="26" height="26" viewBox="0 0 44 44" aria-hidden className="shrink-0">
      <circle cx="22" cy="22" r="22" fill={fill} />
      <g fill="#103d39" stroke="#103d39" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        {mood === 'star' ? (
          <>
            <path d="M11 20q4-5 7 0M26 20q4-5 7 0" fill="none" />
            <path d="M15 26Q22 39 29 26Z" stroke="none" />
          </>
        ) : mood === 'cozy' ? (
          <>
            <ellipse cx="15" cy="19" rx="2.3" ry="3.1" stroke="none" />
            <ellipse cx="29" cy="19" rx="2.3" ry="3.1" stroke="none" />
            <path d="M16 28q6 4 12 0" fill="none" />
            <path d="M36 9q3.5 5 0 6.5-3.5-1.5 0-6.5z" fill="#5ab4f5" stroke="none" />
          </>
        ) : (
          <>
            <ellipse cx="15" cy="19" rx="2.3" ry="3.1" stroke="none" />
            <ellipse cx="29" cy="19" rx="2.3" ry="3.1" stroke="none" />
            <path d="M15 26q7 8 14 0" fill="none" />
          </>
        )}
      </g>
    </svg>
  )
}

function CalorieRing({ calories, goal }: { calories: number; goal: number }) {
  const p = Math.min(pct(calories, goal), 100)
  const over = calories > goal
  const r = (SIZE - STROKE) / 2
  const c = 2 * Math.PI * r
  const remaining = Math.round(goal - calories)
  const animated = useAnimatedNumber(Math.abs(remaining))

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
        <span className="font-display text-[34px] font-extrabold leading-none tracking-tight tabular-nums">{animated}</span>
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

export default function MacroProgress({ date, proteins, fats, carbs, calories, goals }: Props) {
  const calRatio = goals.calories > 0 ? calories / goals.calories : 0
  const protHit = goals.proteins > 0 && proteins >= goals.proteins
  const inZone = calRatio >= 0.85 && calRatio <= 1.05

  // Celebrate only when crossing a milestone interactively during the session
  const mountedRef = useRef(false)
  const prevCalRef = useRef(calories)
  const prevProtRef = useRef(proteins)
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true
      prevCalRef.current = calories
      prevProtRef.current = proteins
      return
    }
    if (proteins > prevProtRef.current && protHit) celebrateOnce(`prot-${date}`, 48)
    else if (calories > prevCalRef.current && inZone) celebrateOnce(`cal-${date}`, 56)
    prevCalRef.current = calories
    prevProtRef.current = proteins
  }, [date, calories, proteins, protHit, inZone])

  const mood = inZone || protHit ? 'star' : calRatio > 1.05 ? 'cozy' : calories > 0 ? 'steady' : 'fresh'
  const caption = inZone && protHit
    ? T('Journée au top !')
    : protHit
      ? T('Objectif protéines atteint !')
      : inZone
        ? T('Pile dans ta cible !')
        : calRatio > 1.05
          ? T('Journée généreuse, demain est un nouveau jour')
          : calories > 0
            ? T('C’est bien parti')
            : T('Prêt pour la journée ?')

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-5">
        <CalorieRing calories={calories} goal={goals.calories} />
        <div className="flex-1 space-y-3 min-w-0">
          <MacroBar label={T('Protéines')} value={proteins} goal={goals.proteins} color="#bcb1fc" />
          <MacroBar label={T('Glucides')} value={carbs} goal={goals.carbs} color="#ffd887" />
          <MacroBar label={T('Lipides')} value={fats} goal={goals.fats} color="#8fd8ea" />
        </div>
      </div>
      <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-white/10 text-white/95 text-[13px] font-semibold">
        <Companion mood={mood} />
        <span className="truncate">{caption}</span>
      </div>
    </div>
  )
}
