import en from './lang/en.json' with { type: 'json' }
import es from './lang/es.json' with { type: 'json' }
import de from './lang/de.json' with { type: 'json' }
import it from './lang/it.json' with { type: 'json' }
import pt from './lang/pt.json' with { type: 'json' }
import foods from './lang/foods.json' with { type: 'json' }

// The French text is the key: T('Étape {0} sur {1}', 1, 3). A text without translation stays in French.
// The language is read once at startup, so changing it reloads the page.

export const LANGS = { fr: 'Français', en: 'English', es: 'Español', de: 'Deutsch', it: 'Italiano', pt: 'Português' }
export type Lang = keyof typeof LANGS
const REGIONS: Record<Lang, string> = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES', de: 'de-DE', it: 'it-IT', pt: 'pt-BR' }
const KEY = 'manger.lang' // absent: the language of the device

const isLang = (code: string | null | undefined): code is Lang => Object.hasOwn(LANGS, code ?? '')
const base = (tag: string) => tag.slice(0, 2).toLowerCase()
const wanted: readonly string[] = navigator.languages?.length ? navigator.languages : [navigator.language || 'fr']

// A public page opens the app in its own language: /manger/?lang=de
const asked = new URLSearchParams(globalThis.location?.search).get('lang')
if (asked !== null) {
  const automatic = wanted.map(base).find(isLang) ?? 'en'
  if (asked === automatic) localStorage.removeItem(KEY)
  else if (isLang(asked)) localStorage.setItem(KEY, asked)
  const url = new URL(location.href)
  url.searchParams.delete('lang')
  history.replaceState(history.state, '', url)
}
const stored = globalThis.localStorage?.getItem(KEY)

export const chosenLang: Lang | '' = isLang(stored) ? stored : ''
export const lang: Lang = chosenLang || wanted.map(base).find(isLang) || 'en'
/** For dates and numbers: the region of the device when it goes with the language. */
export const locale: string = wanted.find(tag => base(tag) === lang && tag.length > 2) ?? REGIONS[lang]

const dictionaries: Record<Lang, Record<string, string>> = { fr: {}, en, es, de, it, pt }
const words = dictionaries[lang]

export function T(text: string, ...values: unknown[]): string {
  return (words[text] ?? text).replace(/\{(\d)\}/g, (_, i) => String(values[i]))
}

const column = ['en', 'es', 'de', 'it', 'pt'].indexOf(lang)
/** Name of a food or category shipped with the app. The stored rows keep their French name, and brands stay as they are. */
export function foodName(name: string): string {
  return (foods as Record<string, string[]>)[name]?.[column] ?? name
}

export function setLang(code: string) {
  if (isLang(code)) localStorage.setItem(KEY, code)
  else localStorage.removeItem(KEY)
  location.reload()
}
