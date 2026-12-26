import { useEffect, useId, useRef, useState } from 'react'
import { T } from '../i18n.ts'
import { parseRecipe, type PastedRecipe } from '../recipeImport'

interface Props { onRecipe: (recipe: PastedRecipe) => void; onClose: () => void }

/** Where to paste by hand, when the phone did not give the copied text or when it was not a recipe. */
export default function PasteRecipe({ onRecipe, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState('')
  const id = useId()
  useEffect(() => { ref.current?.showModal() }, [])
  const recipe = parseRecipe(text)

  return (
    <dialog ref={ref} aria-labelledby={id} className="app-dialog" onCancel={e => { e.preventDefault(); onClose() }}>
      <form className="p-6 text-center space-y-3" onSubmit={e => { e.preventDefault(); if (recipe) onRecipe(recipe) }}>
        <h1 id={id} className="font-display text-xl font-extrabold text-gray-900 leading-tight">{T('Coller une recette')}</h1>
        <p className="text-sm text-gray-500 leading-relaxed">{T('Dans l’app Recettes, ouvre une recette et touche « Copier pour Manger ». Puis colle le texte ici.')}</p>
        <textarea rows={4} autoFocus spellCheck={false} autoCapitalize="off" aria-label={T('Texte copié')} className="field text-sm" value={text} onChange={e => setText(e.target.value)} />
        {text.trim() && !recipe && <p role="alert" className="text-sm text-red-500">{T('Ce texte n’est pas une recette copiée depuis Recettes.')}</p>}
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">{T('Annuler')}</button>
          <button type="submit" disabled={!recipe} className="btn-primary flex-1 disabled:opacity-40">{T('Continuer')}</button>
        </div>
      </form>
    </dialog>
  )
}
