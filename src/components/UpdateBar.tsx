import { useState } from 'react'
import { hasUnsaved, installUpdate, useAvailableVersion } from '../update'
import { toast } from '../toast'

export default function UpdateBar() {
  const version = useAvailableVersion()
  const [busy, setBusy] = useState(false)
  if (!version) return null

  async function update() {
    if (hasUnsaved()) return toast('Enregistre d’abord ta saisie.')
    setBusy(true)
    try {
      await installUpdate()
    } catch {
      setBusy(false)
      toast(hasUnsaved() ? 'Enregistre d’abord ta saisie.' : 'Mise à jour impossible, réessaie.')
    }
  }

  return (
    <div className="update-bar" role="status">
      <span className="flex-1 min-w-0">Nouvelle version disponible : v{version}</span>
      <button onClick={update} disabled={busy} className="shrink-0 min-h-10 px-4 rounded-xl bg-lime text-ink font-bold disabled:opacity-60">
        {busy ? 'Mise à jour…' : 'Mettre à jour'}
      </button>
    </div>
  )
}
