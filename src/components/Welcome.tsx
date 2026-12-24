import { useNavigate } from 'react-router-dom'
import { Check } from 'lucide-react'
import { setTip, startGuide, stopGuide, useGuide } from '../guide'

/** First steps on the home screen. They tick themselves as things get done. */
export default function Welcome() {
  const navigate = useNavigate()
  const { mode, steps, next, offered } = useGuide()
  if (!offered) return null
  const running = mode === 'run'

  return (
    <section className="card p-4 space-y-3">
      <div>
        <h2 className="font-display text-xl font-extrabold text-gray-800">{running ? 'Premiers pas' : 'Bienvenue !'}</h2>
        {!running && <p className="text-[15px] text-gray-500 mt-1">Note ce que tu manges et suis tes calories. Trois étapes suffisent pour démarrer.</p>}
      </div>
      <ol className="space-y-2.5">
        {steps.map((s, i) => (
          <li key={s.id} className={`flex items-center gap-3 text-[15px] font-semibold ${s === next ? 'text-gray-800' : 'text-gray-400'}`}>
            <span className={`w-8 h-8 shrink-0 rounded-full grid place-items-center text-sm ${
              s.done ? 'bg-lime text-ink' : s === next ? 'border-2 border-accent text-gray-800' : 'border-2 border-gray-200'}`}>
              {s.done ? <Check size={17} strokeWidth={3} /> : i + 1}
            </span>
            <span>{s.label}{s.done && <span className="sr-only"> (fait)</span>}</span>
          </li>
        ))}
      </ol>
      {!running && <>
        <button className="btn-primary w-full" onClick={startGuide}>Me guider</button>
        <div className="flex gap-3">
          <button className="btn-secondary flex-1" onClick={() => navigate('/help')}>Voir l’aide</button>
          <button className="btn-secondary flex-1" onClick={stopGuide}>Passer</button>
        </div>
        {!steps[2].done && (
          <button
            className="block mx-auto py-2 text-sm font-semibold text-gray-500 underline underline-offset-4"
            onClick={() => {
              navigate('/profile')
              setTip({ path: '/profile', target: 'drive', text: 'Connecte-toi avec le même compte Google pour retrouver tes repas.' })
            }}
          >
            J’utilise déjà Manger ailleurs
          </button>
        )}
      </>}
    </section>
  )
}
