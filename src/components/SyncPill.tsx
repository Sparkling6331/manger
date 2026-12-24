import { T } from '../i18n.ts'
import { useNavigate } from 'react-router-dom'
import { Cloud, CloudAlert, CloudCheck, CloudOff, RefreshCw } from 'lucide-react'
import { connect, needsAction, syncNow, useSync } from '../sync/engine'

/** Drive state on the hero. One tap does whatever the state calls for. */
export default function SyncPill() {
  const navigate = useNavigate()
  const { status, pending } = useSync()

  const view = {
    off:     { icon: Cloud,      label: T('Synchroniser'), run: () => navigate('/profile') },
    syncing: { icon: RefreshCw,  label: T('Synchro…'),     run: () => {} },
    ok:      { icon: CloudCheck, label: pending ? T('À envoyer') : T('À jour'), run: () => syncNow() },
    offline: { icon: CloudOff,   label: T('Hors ligne'),   run: () => syncNow() },
    reauth:  { icon: CloudAlert, label: T('Reconnecter'),  run: () => connect() },
    error:   { icon: CloudAlert, label: T('Réessayer'),    run: () => syncNow() },
  }[status]
  const urgent = status === 'reauth' || status === 'error'
  const showLabel = needsAction(status)

  return (
    <button
      onClick={view.run}
      aria-label={view.label}
      title={view.label}
      className={`shrink-0 inline-flex items-center gap-1.5 min-h-10 min-w-10 justify-center rounded-full ${showLabel ? 'px-3' : ''} text-[13px] font-semibold ${
        urgent ? 'bg-lime text-ink' : 'bg-white/12 text-white'
      }`}
    >
      <view.icon size={16} className={status === 'syncing' ? 'animate-spin' : ''} />
      {showLabel && <span className={status === 'off' ? 'max-[359px]:hidden' : ''}>{view.label}</span>}
    </button>
  )
}
