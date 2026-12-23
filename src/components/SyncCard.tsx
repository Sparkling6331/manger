import { useEffect, useState } from 'react'
import { Cloud } from 'lucide-react'
import { getClientId, preloadGoogle, setClientId } from '../sync/drive'
import { connect, disconnect, syncNow, useSync } from '../sync/engine'

export default function SyncCard() {
  const sync = useSync()
  const [clientId, setId] = useState(getClientId)
  const [askId, setAskId] = useState(() => !getClientId())
  const valid = /^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId.trim())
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

  function login() {
    setClientId(clientId)
    setAskId(false)
    connect()
  }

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

      {needsLogin && askId && (
        <label className="block text-sm text-gray-500">
          Identifiant client Google (le même que dans Scores)
          <input
            className="field" autoCapitalize="off" autoCorrect="off" spellCheck={false}
            placeholder="xxxx.apps.googleusercontent.com"
            value={clientId} onChange={e => setId(e.target.value)}
          />
        </label>
      )}
      {needsLogin ? (
        <button className="btn-primary w-full disabled:opacity-50" disabled={!valid} onClick={login}>
          {sync.status === 'reauth' ? 'Reconnecter' : 'Se connecter avec Google'}
        </button>
      ) : (
        <button className="btn-secondary w-full" onClick={() => syncNow()}>Synchroniser maintenant</button>
      )}
      <div className="flex justify-center gap-5 text-sm text-gray-400">
        {needsLogin && !askId && <button className="py-2" onClick={() => setAskId(true)}>Changer d’identifiant</button>}
        {sync.status !== 'off' && <button className="py-2" onClick={disconnect}>Se déconnecter</button>}
      </div>
    </div>
  )
}
