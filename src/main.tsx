import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { repairExamples, seedIfEmpty } from './seed.ts'
import { startSync } from './sync/engine.ts'
import { lang } from './i18n.ts'
import { startUpdateChecks } from './update.ts'

document.documentElement.lang = lang
if (lang !== 'fr') document.querySelector<HTMLLinkElement>('link[rel=manifest]')?.setAttribute('href', `${import.meta.env.BASE_URL}manifest-${lang}.webmanifest`)
seedIfEmpty().then(() => repairExamples().catch(console.error)).then(startSync).catch(console.error)
startUpdateChecks()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
