import type { CSSProperties } from 'react'
import { T } from '../i18n.ts'
import { vibrate } from '../utils'

interface Props {
  value: string
  onChange: (next: string) => void
  unit: number
  unitLabel: string
  /** Recent quantities used for this food, shown as one-tap chips. */
  recent?: number[]
}

/** Tactile quick-portion chips + native range slider so users barely need the keyboard. */
export default function QuantityControls({ value, onChange, unit, unitLabel, recent = [] }: Props) {
  const num = parseFloat(value) || 0
  const isPortion = unit === 1

  const setNum = (n: number) => {
    const clean = Math.max(isPortion ? 0.25 : 5, Math.round(n * 100) / 100)
    onChange(String(clean))
    vibrate(12)
  }

  const sliderMin = isPortion ? 0.5 : 10
  const sliderMax = isPortion ? Math.max(5, Math.ceil(num)) : Math.max(400, Math.ceil(num / 50) * 50)
  const sliderStep = isPortion ? 0.5 : 5
  const clamped = Math.min(sliderMax, Math.max(sliderMin, num || sliderMin))

  const presets = isPortion
    ? [0.5, 1, 1.5, 2, 3]
    : [...new Set([...recent.filter(q => q > 0 && q <= 1000).slice(0, 2), 50, 100, 150, 200])].slice(0, 5)

  const sliderStyle = {
    '--attr-min': sliderMin,
    '--attr-max': sliderMax,
    '--control-value': clamped,
  } as CSSProperties

  return (
    <div className="space-y-3">
      <div className="px-1">
        <input
          type="range"
          aria-label={T('Ajuster la quantité')}
          aria-valuetext={`${clamped} ${unitLabel}`}
          min={sliderMin}
          max={sliderMax}
          step={sliderStep}
          value={clamped}
          style={sliderStyle}
          onChange={e => onChange(e.target.value)}
          className="qty-slider"
        />
      </div>

      <div className="flex flex-wrap justify-center gap-1.5">
        {!isPortion && [-50, -10, 10, 50].map(delta => (
          <button
            key={delta}
            type="button"
            onClick={() => setNum(num + delta)}
            className="min-h-9 px-3 rounded-full text-xs font-bold bg-gray-100 text-gray-700 active:scale-95 transition-transform"
          >
            {delta > 0 ? `+${delta}` : delta} g
          </button>
        ))}
        {presets.map(p => (
          <button
            key={p}
            type="button"
            onClick={() => setNum(p)}
            className={`min-h-9 px-3 rounded-full text-xs font-bold active:scale-95 transition-transform ${
              Math.abs(num - p) < 0.01 ? 'bg-accent text-on-accent' : 'bg-green-50 text-green-700'
            }`}
          >
            {p === 0.5 ? '½' : p} {isPortion ? unitLabel : 'g'}
          </button>
        ))}
      </div>
    </div>
  )
}
