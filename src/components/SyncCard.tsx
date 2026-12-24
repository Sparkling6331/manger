import { useEffect } from 'react'
import { Cloud } from 'lucide-react'
import { owner, preloadGoogle } from '../sync/drive'
import { connect, disconnect, openOtherAccount, refuseOtherAccount, syncNow, useSync } from '../sync/engine'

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

  if (sync.otherAccount) {
    const email = sync.otherAccount
    return (
      <div className="card p-4 space-y-3" role="alert">
        <h2 className="font-display text-lg font-extrabold text-gray-800">Ce n’est pas le même compte</h2>
        <p className="text-sm text-gray-500 break-words">
          Cet appareil contient les données de <strong>{owner()}</strong>, et tu viens de te connecter avec <strong>{email}</strong>. Rien n’a été envoyé.
        </p>
        <button className="btn-primary w-full" onClick={refuseOtherAccount}>Garder les données actuelles</button>
        <button className="btn-secondary w-full" onClick={() => openOtherAccount(email)}>Les effacer d’ici et changer de compte</button>
        <p className="text-xs text-gray-400">
          {sync.pending
            ? 'Attention : des modifications ne sont pas encore dans Google Drive et seraient perdues.'
            : 'Le fichier déjà enregistré dans le Google Drive de l’autre compte n’est pas touché.'}
        </p>
      </div>
    )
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

      {needsLogin ? (
        <button data-guide="drive" className="btn-primary w-full" onClick={() => connect()}>
          {sync.status === 'reauth' ? 'Reconnecter' : 'Se connecter avec Google'}
        </button>
      ) : (
        <button data-guide="drive" className="btn-secondary w-full" onClick={() => syncNow()}>Synchroniser maintenant</button>
      )}
      {sync.status !== 'off' && (
        <button className="block mx-auto py-2 text-sm text-gray-400" onClick={disconnect}>Se déconnecter</button>
      )}
    </div>
  )
}
