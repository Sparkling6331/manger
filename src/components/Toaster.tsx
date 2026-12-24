import { T } from '../i18n.ts'
import { dismissToast, useToast } from '../toast'

export default function Toaster() {
  const t = useToast()
  if (!t) return null
  return (
    <div key={t.id} className="toast" role="status">
      <span className="truncate py-2">{t.text}</span>
      {t.undo
        ? <button className="shrink-0 min-h-10 px-3 rounded-full font-bold underline underline-offset-4" onClick={() => { t.undo!(); dismissToast() }}>{T('Annuler')}</button>
        : <span className="w-2" />}
    </div>
  )
}
