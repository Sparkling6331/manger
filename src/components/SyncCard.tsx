import { T, locale } from '../i18n.ts'
import { useEffect } from 'react'
import { Cloud } from 'lucide-react'
import { owner, preloadGoogle } from '../sync/drive'
import { connect, disconnect, openOtherAccount, refuseOtherAccount, syncNow, useSync } from '../sync/engine'

export default function SyncCard() {
  const sync = useSync()
  const needsLogin = sync.status === 'off' || sync.status === 'reauth'

  useEffect(() => { if (needsLogin) preloadGoogle().catch(() => {}) }, [needsLogin])

  const text = {
    off: T('Retrouve tes repas sur tous tes appareils. Tout est rangé dans un fichier de ton Google Drive.'),
    syncing: T('Synchronisation en cours…'),
    ok: sync.pending ? T('Des modifications partent dans un instant.') : T('Tout est à jour.'),
    offline: T('Hors ligne. Tes saisies sont gardées ici et partiront au retour du réseau.'),
    reauth: T('Google demande de confirmer la connexion. Tes saisies sont gardées ici en attendant.'),
    error: T('La synchronisation a échoué. Tes saisies sont gardées ici.'),
  }[sync.status]

  if (sync.otherAccount) {
    const email = sync.otherAccount
    return (
      <div className="card p-4 space-y-3" role="alert">
        <h2 className="font-display text-lg font-extrabold text-gray-800">{T('Ce n’est pas le même compte')}</h2>
        <p className="text-sm text-gray-500 break-words">
          {T('Cet appareil contient les données de {0}, et tu viens de te connecter avec {1}. Rien n’a été envoyé.', owner(), email)}
        </p>
        <button className="btn-primary w-full" onClick={refuseOtherAccount}>{T('Garder les données actuelles')}</button>
        <button className="btn-secondary w-full" onClick={() => openOtherAccount(email)}>{T('Les effacer d’ici et changer de compte')}</button>
        <p className="text-xs text-gray-400">
          {sync.pending
            ? T('Attention : des modifications ne sont pas encore dans Google Drive et seraient perdues.')
            : T('Le fichier déjà enregistré dans le Google Drive de l’autre compte n’est pas touché.')}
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
        <p className="text-xs text-gray-400">{T('Dernière synchro : {0}', new Date(sync.lastSync).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</p>
      )}

      {needsLogin ? (
        <button data-guide="drive" className="btn-primary w-full" onClick={() => connect()}>
          {sync.status === 'reauth' ? T('Reconnecter') : T('Se connecter avec Google')}
        </button>
      ) : (
        <button data-guide="drive" className="btn-secondary w-full" onClick={() => syncNow()}>{T('Synchroniser maintenant')}</button>
      )}
      {sync.status !== 'off' && (
        <button className="block mx-auto py-2 text-sm text-gray-400" onClick={disconnect}>{T('Se déconnecter')}</button>
      )}
    </div>
  )
}
