import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import { setTip, stopGuide, useGuide, type Tip } from '../guide'

interface Advice { text: string; target?: string; go?: string; end?: string; later?: boolean }

/** Says what to do next, above the navigation bar, while the guide is running. */
export default function Coach() {
  const { mode, tip, ready, steps, next } = useGuide()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  // The tip is given just before the page changes, and goes away once that page is left.
  const arrived = useRef<Tip | null>(null)
  useEffect(() => {
    if (!tip) return
    if (tip.path === pathname) arrived.current = tip
    else if (arrived.current === tip) setTip(null)
  }, [tip, pathname])

  let advice: Advice | null = null
  if (tip) advice = tip.path === pathname ? { text: tip.text, target: tip.target, end: 'OK' } : null
  else if (mode === 'run' && ready) {
    if (!next) advice = { text: 'Bravo, tu sais l’essentiel ! L’aide reste dans ton profil.', end: 'C’est compris' }
    else if (next.id === 'food') advice = pathname === '/'
      ? { text: 'Touche « Ajouter » pour noter ce que tu as mangé.', target: 'add' }
      : { text: 'Note un premier aliment depuis l’écran Repas.', go: '/' }
    else if (next.id === 'goals') advice = pathname === '/profile'
      ? { text: 'Remplis ces cases : tes besoins se calculent seuls. Puis touche « Enregistrer ».', target: 'goals' }
      : { text: 'Bien ! Maintenant, règle tes objectifs.', go: '/profile' }
    else advice = pathname === '/profile'
      ? { text: 'Connecte ton Google Drive pour ne rien perdre. C’est facultatif.', target: 'drive', later: true }
      : { text: 'Dernière étape : mettre tes repas à l’abri.', go: '/profile' }
  }

  const target = advice?.target
  useEffect(() => {
    if (!target) return
    document.body.dataset.coach = target
    // The page may still be loading its data.
    const timer = setTimeout(() => document.querySelector(`[data-guide="${target}"]`)?.scrollIntoView({ block: 'nearest' }), 150)
    return () => { clearTimeout(timer); delete document.body.dataset.coach }
  }, [target, pathname])

  if (!advice) return null
  const place = !tip && next ? steps.indexOf(next) + 1 : 0
  return (
    <div className="coach-bar">
      <div role="status" className="flex-1 min-w-0 py-1">
        {place > 0 && <span className="block text-xs font-bold text-lime">Étape {place} sur {steps.length}</span>}
        <span className="block leading-snug">{advice.text}</span>
      </div>
      {advice.go && <button className="coach-go" onClick={() => navigate(advice.go!)}>Y aller</button>}
      {advice.end && <button className="coach-go" onClick={tip ? () => setTip(null) : stopGuide}>{advice.end}</button>}
      {advice.later && <button className="coach-go" onClick={stopGuide}>Plus tard</button>}
      {!tip && next && !advice.later && (
        <button aria-label="Arrêter le guide" className="w-11 h-11 grid place-items-center shrink-0 text-white/80" onClick={stopGuide}><X size={19} /></button>
      )}
    </div>
  )
}
