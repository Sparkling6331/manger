import { ChevronDown, ChevronLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { setTip, startGuide, useGuide, type Tip } from '../guide'

const TOPICS: { title: string; text: string; show?: Tip }[] = [
  {
    title: 'Noter ce que je mange',
    text: 'Sur l’écran Repas, touche « Ajouter » et tape le nom de l’aliment. Le bouton + l’ajoute tel quel. Touche son nom pour changer la quantité. Tu peux en ajouter plusieurs, puis toucher « Terminé ».',
    show: { path: '/', target: 'add', text: 'C’est ici : « Ajouter ».' },
  },
  {
    title: 'Corriger ou supprimer un aliment',
    text: 'Touche l’aliment dans la journée pour changer sa quantité ou le déplacer vers un autre repas. Pour le supprimer, fais-le glisser vers la gauche. « Annuler » apparaît juste après.',
  },
  {
    title: 'Je ne trouve pas un aliment',
    text: 'Essaie un mot plus simple ou la marque. S’il n’existe pas, touche « Saisir à la main » sous les résultats et recopie les valeurs de l’emballage. Il sera proposé les fois suivantes.',
  },
  {
    title: 'Changer de jour',
    text: 'Fais glisser la date en haut de l’écran, ou touche les flèches. Touche la date pour choisir un jour dans le calendrier.',
  },
  {
    title: 'Manger la même chose que la veille',
    text: 'Quand un repas est vide, « La veille » le remplit avec celui du jour précédent. En bas d’une journée vide, « Reprendre toute la veille » copie tous les repas.',
  },
  {
    title: 'Régler mes objectifs',
    text: 'Dans Profil, tes informations servent à calculer tes besoins. Tu peux aussi écrire tes propres objectifs. Touche « Enregistrer » pour finir.',
    show: { path: '/profile', target: 'goals', text: 'Remplis ces cases, puis touche « Enregistrer » plus bas.' },
  },
  {
    title: 'Créer une recette',
    text: 'Ajoute les ingrédients et indique le nombre de parts. Les calories par part sont calculées, et la recette apparaît ensuite dans la recherche.',
    show: { path: '/recipes', target: 'recipe', text: 'Touche « Nouvelle » pour créer une recette.' },
  },
  {
    title: 'Suivre mon poids',
    text: 'Dans Poids, touche « Peser » et note le chiffre du jour. La courbe se construit au fil des pesées.',
    show: { path: '/weight', target: 'weigh', text: 'Touche « Peser » pour noter ton poids.' },
  },
  {
    title: 'Retrouver mes repas sur un autre appareil',
    text: 'Connecte-toi à Google Drive dans le profil de chaque appareil, avec le même compte. Tes repas sont rangés dans un fichier de ton Drive. Sans connexion, ils n’existent que sur cet appareil.',
    show: { path: '/profile', target: 'drive', text: 'La connexion à Google Drive se fait ici.' },
  },
  {
    title: 'Installer Manger sur le téléphone',
    text: 'Sur iPhone, ouvre Manger dans Safari, touche Partager, puis « Sur l’écran d’accueil ». Sur Android, ouvre le menu de Chrome, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
  },
]

export default function Help() {
  const navigate = useNavigate()
  const { next } = useGuide()

  return (
    <div className="p-4 space-y-4 pb-8">
      <div className="flex items-center gap-1 pt-2">
        <button aria-label="Retour" onClick={() => navigate(-1)} className="p-2.5 -ml-2.5 rounded-xl text-gray-500 active:bg-gray-100"><ChevronLeft size={22} /></button>
        <h1 className="page-title">Aide</h1>
      </div>

      {next && (
        <button className="btn-primary w-full" onClick={() => { startGuide(); navigate('/') }}>Me guider pas à pas</button>
      )}

      <div className="card overflow-hidden">
        {TOPICS.map(({ title, text, show }) => (
          <details key={title} name="help" className="group border-b border-gray-100 last:border-0">
            <summary className="flex items-center gap-3 px-4 min-h-14 py-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-[15px] font-semibold text-gray-800">
              <span className="flex-1">{title}</span>
              <ChevronDown size={19} className="shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
            </summary>
            <div className="px-4 pb-4 space-y-3">
              <p className="text-[15px] leading-relaxed text-gray-500">{text}</p>
              {show && <button className="chip !min-h-11 !px-5" onClick={() => { navigate(show.path); setTip(show) }}>Me montrer</button>}
            </div>
          </details>
        ))}
      </div>
    </div>
  )
}
