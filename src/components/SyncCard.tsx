import { useEffect } from 'react'
import { Cloud } from 'lucide-react'
import { preloadGoogle } from '../sync/drive'
import { connect, disconnect, syncNow, useSync } from '../sync/engine'

export default function SyncCard() {
  const sync = useSync()
  const needsLogin = sync.status === 'off' || sync.status === 'reauth'

  useEffect(() => { if (needsLogin) preloadGoogle().catch(() => {}) }, [needsLogin])

  const text = {
    off: 'Retrouve tes repas sur tous tes appareils. Tout est rangé dans un fichier de ton Google Drive.',
    syncing: 'Synchronisation en cours…',
    ok: sync.pending ? 'Des modifications partent dans un instant.' : 'Tout est à jour.',
    offline: 'Hors ligne. Tes saisies sont gardées ici et partiront au retour du réseau.',
    reauth: 'Google demande de confirmer la connexion. Tes saisies sont gardées ici en attendant.',
    error: 'La synchronisation a échoué. Tes saisies sont gardées ici.',
  }[sync.status]

  return (
    <div className="card p-4 space-y-3">
      <h2 className="font-display text-lg font-extrabold text-gray-800 flex items-center gap-2">
        <Cloud size={20} /> Google Drive
      </h2>
      <p className="text-sm text-gray-500">{text}</p>
      {sync.message && <p className="text-sm text-red-500" role="alert">{sync.message}</p>}
      {sync.lastSync && sync.status !== 'off' && (
        <p className="text-xs text-gray-400">
          Dernière synchro : {new Date(sync.lastSync).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
        </p>
      )}

      {needsLogin ? (
        <button className="btn-primary w-full" onClick={() => connect()}>
          {sync.status === 'reauth' ? 'Reconnecter' : 'Se connecter avec Google'}
        </button>
      ) : (
        <button className="btn-secondary w-full" onClick={() => syncNow()}>Synchroniser maintenant</button>
      )}
      {sync.status !== 'off' && (
        <button className="block mx-auto py-2 text-sm text-gray-400" onClick={disconnect}>Se déconnecter</button>
      )}
    </div>
  )
}
