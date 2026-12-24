import { T } from './i18n.ts'
/**
 * Tours started from the help page. Each one goes on until its end or until the person closes it.
 * A step moves on when the app calls signal('…') for something really done, or with "Suivant".
 */
export interface TourStep {
  path: string
  text: string
  target?: string
  /** What happened → how many steps to move, forward or back. */
  on?: Record<string, number>
  /** How far "Suivant" goes. 0: the step cannot be skipped. Default 1. */
  skip?: number
  /** The step takes place in a window, which shows the text itself. */
  sheet?: boolean
}
export type Tour = TourStep[]

const FOOD: Tour = [
  { path: '/', target: 'add', text: T('Touche « Ajouter » pour noter ce que tu manges.'), on: { 'search-open': 1 }, skip: 3 },
  { path: '/', sheet: true, text: T('Choisis un aliment.'), on: { 'food-added': 1, 'search-closed': -1 } },
  { path: '/', sheet: true, text: T('C’est noté ! Ajoute autre chose, ou touche « Terminé ».'), on: { 'search-closed': 1 } },
]
const EDIT: Tour = [
  { path: '/', target: 'entry', text: T('Pour corriger une quantité, touche l’aliment dans ta journée.'), on: { 'edit-open': 1 }, skip: 2 },
  { path: '/', sheet: true, text: T('Change la quantité ou le repas, puis touche « Enregistrer ».'), on: { 'edit-closed': 1 } },
  { path: '/', target: 'entry', text: T('Pour supprimer un aliment, fais-le glisser vers la gauche.') },
]
const DAY: Tour = [
  { path: '/', target: 'date', text: T('Pour voir un autre jour, touche les flèches ou la date, ou fais glisser la date.') },
]
const OTHERS: Tour = [
  { path: '/history', text: T('Ici, tu retrouves le résumé de tes journées passées.') },
  { path: '/recipes', target: 'recipe', text: T('Crée ici tes plats habituels. Ils apparaissent ensuite dans la recherche.') },
  { path: '/weight', target: 'weigh', text: T('Note ton poids ici pour voir la courbe évoluer.') },
  { path: '/profile', text: T('Ici, tu règles tes objectifs et la connexion à Google Drive. L’aide est en haut.') },
]

export type TourId = 'visit' | 'food' | 'edit' | 'day' | 'goals' | 'recipe' | 'weigh' | 'drive'
export const TOURS: Record<TourId, Tour> = {
  visit: [...FOOD, ...EDIT, ...DAY, ...OTHERS],
  food: [...FOOD, ...EDIT, ...DAY],
  edit: EDIT,
  day: DAY,
  goals: [
    { path: '/profile', target: 'goals', text: T('Remplis ou corrige ces cases, puis touche « Enregistrer » plus bas.'), on: { 'profile-saved': 1 }, skip: 0 },
    { path: '/', text: T('C’est enregistré. Tes objectifs s’affichent en haut de cet écran.') },
  ],
  recipe: [
    { path: '/recipes', target: 'recipe', text: T('Touche « Nouvelle ».'), on: { 'recipe-open': 1 }, skip: 0 },
    { path: '/recipes', target: 'ingredient', text: T('Donne un nom à ta recette, puis touche « Ajouter un ingrédient ».'), on: { 'ingredient-added': 1, 'recipe-closed': -1 }, skip: 0 },
    { path: '/recipes', target: 'recipe-save', text: T('Ajoute les autres ingrédients et indique le nombre de parts. Puis touche « Enregistrer » en haut.'), on: { 'recipe-saved': 1, 'recipe-closed': -2 }, skip: 0 },
    { path: '/recipes', text: T('Ta recette est prête ! Tu la trouveras en cherchant son nom quand tu ajoutes un aliment.') },
  ],
  weigh: [
    { path: '/weight', target: 'weigh', text: T('Touche « Peser ».'), on: { 'weigh-open': 1 }, skip: 0 },
    { path: '/weight', sheet: true, text: T('Note ton poids du jour, puis touche « Enregistrer ».'), on: { 'weigh-saved': 1, 'weigh-closed': -1 } },
    { path: '/weight', text: T('C’est noté ! La courbe apparaît à partir de deux pesées.') },
  ],
  drive: [
    { path: '/profile', target: 'drive', text: T('La connexion à Google Drive se fait ici, avec le même compte sur chaque appareil.') },
  ],
}
