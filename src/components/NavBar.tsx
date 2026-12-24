import { T } from '../i18n.ts'
import { NavLink } from 'react-router-dom'
import { UtensilsCrossed, CalendarDays, Scale, User, ChefHat } from 'lucide-react'

const tabs = [
  { to: '/', icon: UtensilsCrossed, label: T('Repas') },
  { to: '/history', icon: CalendarDays, label: T('Historique') },
  { to: '/recipes', icon: ChefHat, label: T('Recettes') },
  { to: '/weight', icon: Scale, label: T('Poids') },
  { to: '/profile', icon: User, label: T('Profil') },
]

export default function NavBar() {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 pb-safe bg-card border-t border-gray-200">
      <div className="max-w-[640px] mx-auto flex px-2 py-1.5">
        {tabs.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `group flex-1 flex flex-col items-center gap-0.5 py-1 text-xs font-semibold ${isActive ? 'text-green-700' : 'text-gray-400'}`
            }
          >
            <span className="grid place-items-center w-14 h-8 rounded-full transition-colors group-aria-[current=page]:bg-green-100 group-active:scale-90">
              <Icon size={21} />
            </span>
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
