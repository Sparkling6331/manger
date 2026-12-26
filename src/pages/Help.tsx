import { T } from '../i18n.ts'
import { useEffect } from 'react'
import { ChevronDown, ChevronLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { startGuide, startTour, useGuide } from '../guide'
import { TOURS, type TourId } from '../tours'

const TOPICS: { title: string; text: string; show?: TourId }[] = [
  {
    title: T('Noter ce que je mange'),
    text: T('Sur l’écran Repas, touche « Ajouter » et tape le nom de l’aliment. Le bouton + l’ajoute tel quel. Touche son nom pour changer la quantité. Tu peux en ajouter plusieurs, puis toucher « Terminé ».'),
    show: 'food',
  },
  {
    title: T('Corriger ou supprimer un aliment'),
    text: T('Touche l’aliment dans la journée pour changer sa quantité ou le déplacer vers un autre repas. Pour le supprimer, fais-le glisser vers la gauche. « Annuler » apparaît juste après.'),
    show: 'edit',
  },
  {
    title: T('Je ne trouve pas un aliment'),
    text: T('Essaie un mot plus simple ou la marque. S’il n’existe pas, touche « Saisir à la main » sous les résultats et recopie les valeurs de l’emballage. Il sera proposé les fois suivantes.'),
  },
  {
    title: T('Changer de jour'),
    text: T('Fais glisser la date en haut de l’écran, ou touche les flèches. Touche la date pour choisir un jour dans le calendrier.'),
    show: 'day',
  },
  {
    title: T('Manger la même chose que la veille'),
    text: T('Quand un repas est vide, « La veille » le remplit avec celui du jour précédent. En bas d’une journée vide, « Reprendre toute la veille » copie tous les repas.'),
  },
  {
    title: T('Régler mes objectifs'),
    text: T('Dans Profil, tes informations servent à calculer tes besoins. Tu peux aussi écrire tes propres objectifs. Touche « Enregistrer » pour finir.'),
    show: 'goals',
  },
  {
    title: T('Créer une recette'),
    text: T('Ajoute les ingrédients et indique le nombre de parts. Les calories par part sont calculées, et la recette apparaît ensuite dans la recherche.'),
    show: 'recipe',
  },
  {
    title: T('Reprendre une recette de l’app Recettes'),
    text: T('Dans Recettes, ouvre une recette et touche « Copier pour Manger ». Ici, dans l’écran Recettes, touche « Coller une recette », vérifie, puis touche « Enregistrer ». Le nombre de parts est celui de la recette d’origine.'),
  },
  {
    title: T('Suivre mon poids'),
    text: T('Dans Poids, touche « Peser » et note le chiffre du jour. La courbe se construit au fil des pesées.'),
    show: 'weigh',
  },
  {
    title: T('Retrouver mes repas sur un autre appareil'),
    text: T('Connecte-toi à Google Drive dans le profil de chaque appareil, avec le même compte. Tes repas sont rangés dans un fichier de ton Drive. Sans connexion, ils n’existent que sur cet appareil.'),
    show: 'drive',
  },
  {
    title: T('Installer Manger sur le téléphone'),
    text: T('Sur iPhone, ouvre Manger dans Safari, touche Partager, puis « Sur l’écran d’accueil ». Sur Android, ouvre le menu de Chrome, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».'),
  },
]

export default function Help() {
  const navigate = useNavigate()
  const { next } = useGuide()
  // Braces matter: recent browsers return a promise here, which React would take for a clean-up function.
  useEffect(() => { window.scrollTo(0, 0) }, [])
  function open(id: TourId) {
    startTour(id)
    navigate(TOURS[id][0].path)
  }

  return (
    <div className="p-4 space-y-4 pb-8">
      <div className="flex items-center gap-1 pt-2">
        <button aria-label={T('Retour')} onClick={() => navigate(-1)} className="p-2.5 -ml-2.5 rounded-xl text-gray-500 active:bg-gray-100"><ChevronLeft size={22} /></button>
        <h1 className="page-title">{T('Aide')}</h1>
      </div>

      {next && (
        <button className="btn-primary w-full" onClick={() => { startGuide(); navigate('/') }}>{T('Me guider pas à pas')}</button>
      )}

      <button className={`${next ? 'btn-secondary' : 'btn-primary'} w-full`} onClick={() => open('visit')}>{T('Visite complète de l’app')}</button>

      <p className="text-[15px] text-gray-500">{T('Touche une question pour lire la réponse. Avec «\u00a0pas à pas\u00a0», l’app te montre aussi comment faire.')}</p>

      <div className="card overflow-hidden">
        {TOPICS.map(({ title, text, show }) => (
          <details key={title} name="help" className="group border-b border-gray-100 last:border-0">
            <summary className="flex items-center gap-3 px-4 min-h-14 py-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-[15px] font-semibold text-gray-800">
              <span className="flex-1">{title}</span>
              {show && <span className="shrink-0 rounded-full bg-green-50 px-2.5 py-1 text-xs font-bold text-green-700">{T('pas à pas')}</span>}
              <ChevronDown size={19} className="shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
            </summary>
            <div className="px-4 pb-4 space-y-3">
              <p className="text-[15px] leading-relaxed text-gray-500">{text}</p>
              {show && <button className="chip !min-h-11 !px-5" onClick={() => open(show)}>{T('Me montrer')}</button>}
            </div>
          </details>
        ))}
      </div>
    </div>
  )
}
