import { T } from '../i18n.ts'
import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'
import { endTour, moveTour, stopGuide, useGuide } from '../guide'
import { TOURS } from '../tours'

interface Advice { text: string; target?: string; go?: string; end?: string; later?: boolean; skip?: number }

/** Says what to do next, above the navigation bar, while the guide is running. */
export default function Coach() {
  const { mode, tour, step, ready, steps, next } = useGuide()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  let advice: Advice | null = null
  if (tour && step) {
    const skip = step.skip ?? 1
    const last = tour.at === TOURS[tour.id].length - 1
    // Someone who wanders off keeps the thread: the bar offers the way back.
    if (pathname !== step.path) advice = { text: step.text, go: step.path }
    else advice = { text: step.text, target: step.target, end: last ? T('Terminer') : undefined, skip: last ? 0 : skip }
  }
  else if (mode === 'run' && ready) {
    if (!next) advice = { text: T('Bravo, tu sais l’essentiel ! L’aide reste dans ton profil.'), end: T('C’est compris') }
    else if (next.id === 'food') advice = pathname === '/'
      ? { text: T('Touche « Ajouter » pour noter ce que tu as mangé.'), target: 'add' }
      : { text: T('Note un premier aliment depuis l’écran Repas.'), go: '/' }
    else if (next.id === 'goals') advice = pathname === '/profile'
      ? { text: T('Remplis ces cases : tes besoins se calculent seuls. Puis touche « Enregistrer ».'), target: 'goals' }
      : { text: T('Bien ! Maintenant, règle tes objectifs.'), go: '/profile' }
    else advice = pathname === '/profile'
      ? { text: T('Connecte ton Google Drive pour ne rien perdre. C’est facultatif.'), target: 'drive', later: true }
      : { text: T('Dernière étape : mettre tes repas à l’abri.'), go: '/profile' }
  }

  const target = advice?.target
  useEffect(() => {
    if (!target) return
    document.body.dataset.coach = target
    // The page may still be loading its data.
    const timer = setTimeout(() => document.querySelector(`[data-guide="${target}"]`)?.scrollIntoView({ block: 'nearest' }), 150)
    return () => { clearTimeout(timer); delete document.body.dataset.coach }
  }, [target, pathname, tour])

  if (!advice) return null
  const place = tour ? tour.at + 1 : next ? steps.indexOf(next) + 1 : 0
  const total = tour ? TOURS[tour.id].length : steps.length
  const close = tour ? endTour : stopGuide
  function forward(by: number) {
    const to = moveTour(by)
    if (to && to.path !== pathname) navigate(to.path)
  }
  return (
    <div className="coach-bar">
      <div role="status" className="flex-1 min-w-0 py-1">
        {place > 0 && total > 1 && <span className="block text-xs font-bold text-lime">{T('Étape {0} sur {1}', place, total)}</span>}
        <span className="block leading-snug">{advice.text}</span>
      </div>
      {advice.go && <button className="coach-go" onClick={() => navigate(advice.go!)}>{T('Y aller')}</button>}
      {advice.end && <button className="coach-go" onClick={close}>{advice.end}</button>}
      {!!advice.skip && <button className="coach-go" onClick={() => forward(advice.skip!)}>{T('Suivant')}</button>}
      {advice.later && <button className="coach-go" onClick={stopGuide}>{T('Plus tard')}</button>}
      {!advice.end && !advice.later && (
        <button aria-label={T('Arrêter le guide')} className="w-11 h-11 grid place-items-center shrink-0 text-white/80" onClick={close}><X size={19} /></button>
      )}
    </div>
  )
}
