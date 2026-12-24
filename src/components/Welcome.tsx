import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

const KEY = 'manger.welcomed'

/** Shown until the person fills in a profile, or puts it off. */
export default function Welcome() {
  const navigate = useNavigate()
  const [hidden, setHidden] = useState(() => localStorage.getItem(KEY) === '1')
  if (hidden) return null

  return (
    <section className="card p-4 space-y-3">
      <h2 className="font-display text-xl font-extrabold text-gray-800">Bienvenue !</h2>
      <p className="text-[15px] text-gray-500">
        Note ce que tu manges et suis tes calories. Les objectifs affichés sont un exemple : indique les tiens dans ton profil.
      </p>
      <button className="btn-primary w-full" onClick={() => navigate('/profile')}>Régler mon profil</button>
      <p className="text-sm text-gray-400">
        Tu utilises déjà Manger ailleurs ? Connecte-toi à Google Drive depuis ton profil pour tout retrouver.
      </p>
      <button
        className="block mx-auto py-2 text-sm font-semibold text-gray-400"
        onClick={() => { localStorage.setItem(KEY, '1'); setHidden(true) }}
      >
        Plus tard
      </button>
    </section>
  )
}
