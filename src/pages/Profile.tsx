import { useState, useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Save, Download, Upload, Check, CircleHelp, List } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { db } from '../db'
import { signal } from '../guide'
import { APP_VERSION, useUnsaved } from '../update'
import SyncCard from '../components/SyncCard'
import { fromBackup } from '../sync/identity'
import { eraseDevice, mergeBackup } from '../sync/engine'
import { isLinked } from '../sync/drive'
import { SYNC_TABLES, type Tables } from '../sync/types'
import { DEFAULT_GOALS, exportJSON, isExample } from '../utils'
import { useProductBase } from '../productBase'
import { toast } from '../toast'
import type { MealEntry, UserProfile } from '../types'

const OFF_META_KEY = 'offLastSync'
export const OFF_LIMIT_KEY = 'offResultsLimit'
export const OFF_LIMIT_DEFAULT = 25

const ACTIVITY_OPTIONS = [
  { value: 1.37, label: "Pas d'activité physique / emploi sédentaire" },
  { value: 1.55, label: 'Sport 1 à 2 fois par semaine' },
  { value: 1.70, label: 'Sport 3 à 4 fois par semaine' },
  { value: 1.90, label: 'Sport tous les jours' },
]

function calcAge(birthDate: string): number {
  return new Date().getFullYear() - new Date(birthDate + 'T00:00:00').getFullYear()
}

function mifflin(weight: number, height: number, age: number, gender: 'male' | 'female'): number {
  return 10 * weight + 6.25 * height - 5 * age + (gender === 'male' ? 5 : -161)
}

function calcNeeds(weight: number, height: number, age: number, gender: 'male' | 'female', activity: number, split: { p: number; c: number; f: number }) {
  const bmr = mifflin(weight, height, age, gender)
  const tdee = Math.round(bmr * activity)
  const proteins = Math.round((tdee * split.p) / 4)
  const carbs = Math.round((tdee * split.c) / 4)
  const fats = Math.round((tdee * split.f) / 9)
  const imc = weight / Math.pow(height / 100, 2)
  return { bmr: Math.round(bmr), tdee, proteins, carbs, fats, imc: Math.round(imc * 10) / 10 }
}

// Actual weight: 15% P / 55% G / 30% L
const SPLIT_ACTUAL = { p: 0.15, c: 0.55, f: 0.30 }
// Lean mass: 15% P / 50% G / 35% L
const SPLIT_LEAN = { p: 0.15, c: 0.50, f: 0.35 }

interface ResultColProps {
  label: string
  needs: ReturnType<typeof calcNeeds>
  onApply: () => void
  active: boolean
}

function ResultCol({ label, needs, onApply, active }: ResultColProps) {
  return (
    <div className={`flex-1 rounded-xl p-3 border-2 transition-colors ${active ? 'border-green-500 bg-green-50' : 'border-gray-100 bg-gray-50'}`}>
      <p className="text-xs font-semibold text-gray-500 mb-2 text-center">{label}</p>
      <div className="space-y-1.5 text-sm">
        <Row label="IMC" value={`${needs.imc}`} />
        <Row label="BMR" value={`${needs.bmr} kcal`} />
        <Row label="Objectif" value={`${needs.tdee} kcal`} highlight />
        <Row label="Protéines" value={`${needs.proteins} g`} />
        <Row label="Glucides" value={`${needs.carbs} g`} />
        <Row label="Lipides" value={`${needs.fats} g`} />
      </div>
      <button
        onClick={onApply}
        className={`w-full mt-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
          active ? 'bg-accent text-on-accent' : 'bg-card border border-gray-200 text-gray-600'
        }`}
      >
        {active && <Check size={13} />}
        {active ? 'Objectifs actifs' : 'Utiliser ces objectifs'}
      </button>
    </div>
  )
}

function describe(t: Tables): string {
  const days = [...new Set(t.mealEntries.map(r => (r as unknown as MealEntry).date))].sort()
  const day = (d: string) => new Date(d + 'T12:00').toLocaleDateString('fr-FR')
  const meals = days.length ? `${t.mealEntries.length} aliments mangés, du ${day(days[0])} au ${day(days.at(-1)!)}` : 'Aucun repas'
  return `${meals} · ${t.weightEntries.length} pesées · ${t.recipes.length} recettes · ${t.foods.length} aliments dans l’index`
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-gray-500 text-xs">{label}</span>
      <span className={`font-semibold text-xs ${highlight ? 'text-green-700' : 'text-gray-700'}`}>{value}</span>
    </div>
  )
}

export default function Profile() {
  const navigate = useNavigate()
  const profile = useLiveQuery(() => db.profile.get(1))
  const [form, setForm] = useState<Partial<UserProfile>>({})
  const [saved, setSaved] = useState(false)
  const [activeCol, setActiveCol] = useState<'actual' | 'lean'>('lean')
  const base = useProductBase()
  const importedCount = useLiveQuery(() => db.offProducts.count()) ?? 0
  const [backup, setBackup] = useState<{ name: string; tables: Tables; present: (keyof Tables)[]; limit?: number } | null>(null)
  const [removing, setRemoving] = useState(false)
  const [offLimit, setOffLimit] = useState(() => parseInt(localStorage.getItem(OFF_LIMIT_KEY) ?? String(OFF_LIMIT_DEFAULT)))

  useEffect(() => {
    if (profile) {
      // The example is not the person's data: start from an empty form.
      setForm(isExample(profile) ? {} : profile)
      // Detect which column is currently active based on saved goals
      if (profile.goals && !isExample(profile)) {
        const age = calcAge(profile.birthDate)
        const needsLean = calcNeeds(
          profile.targetWeight ?? profile.currentWeight,
          profile.height, age, profile.gender, profile.activityLevel, SPLIT_LEAN
        )
        setActiveCol(profile.goals.calories === needsLean.tdee ? 'lean' : 'actual')
      }
    }
  }, [profile])

  const example = isExample(profile)
  const edited = profile !== undefined && !example && Object.entries(form).some(([k, v]) => JSON.stringify(v) !== JSON.stringify(profile[k as keyof UserProfile]))
  useUnsaved(edited || (example && Object.keys(form).length > 0))

  function update(patch: Partial<UserProfile>) {
    setForm(f => ({ ...f, ...patch }))
  }

  const age = form.birthDate ? calcAge(form.birthDate) : 0
  const w = form.currentWeight ?? 0
  const wLean = form.targetWeight ?? w
  const h = form.height ?? 0
  const g = form.gender ?? 'male'
  const a = form.activityLevel ?? 1.55

  const needsActual = form.gender && w && h && age ? calcNeeds(w, h, age, g, a, SPLIT_ACTUAL) : null
  const needsLean = form.gender && wLean && h && age ? calcNeeds(wLean, h, age, g, a, SPLIT_LEAN) : null

  function applyGoals(col: 'actual' | 'lean') {
    const needs = col === 'actual' ? needsActual : needsLean
    if (!needs) return
    setActiveCol(col)
    setForm(f => ({
      ...f,
      goals: {
        calories: needs.tdee,
        proteins: needs.proteins,
        carbs: needs.carbs,
        fats: needs.fats,
      },
    }))
  }

  /** Frees the space of the base imported by hand in earlier versions. In small steps: iOS drops the database otherwise. */
  async function removeImported() {
    setRemoving(true)
    try {
      for (;;) {
        const ids = await db.offProducts.limit(2000).primaryKeys()
        if (!ids.length) break
        await db.offProducts.bulkDelete(ids)
      }
      localStorage.removeItem(OFF_META_KEY)
      toast('Ancienne base supprimée')
    } catch {
      toast('Suppression interrompue, réessaie.')
    } finally {
      setRemoving(false)
    }
  }

  async function handleSave() {
    if (example && !Object.keys(form).length) { toast('Complète d’abord ton profil ou tes objectifs.'); return }
    const goals = { ...(needsLean ? {
      calories: needsLean.tdee, proteins: needsLean.proteins, carbs: needsLean.carbs, fats: needsLean.fats,
    } : DEFAULT_GOALS) }
    // A field left empty keeps the calculated value.
    for (const k of Object.keys(goals) as (keyof typeof goals)[]) {
      const v = form.goals?.[k]
      if (v !== undefined && Number.isFinite(v)) goals[k] = v
    }
    await db.profile.put({ ...form, activityLevel: a, id: 1, goals } as UserProfile)
    signal('profile-saved')
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  async function handleErase() {
    if (!window.confirm(isLinked()
      ? 'Effacer les données de Manger sur cet appareil ? Ton fichier Google Drive est conservé, mais les modifications pas encore envoyées seront perdues.'
      : 'Effacer les données de Manger sur cet appareil ? Sans sauvegarde, elles seront perdues définitivement.')) return
    try {
      await eraseDevice()
      toast('Données effacées de cet appareil')
    } catch {
      toast('Effacement impossible, réessaie.')
    }
  }

  async function handleExport() {
    const [foods, recipes, mealEntries, history, weightEntries, profileData] = await Promise.all([
      db.foods.toArray(), db.recipes.toArray(), db.mealEntries.toArray(),
      db.history.toArray(), db.weightEntries.toArray(), db.profile.toArray(),
    ])
    const date = new Date().toISOString().split('T')[0]
    exportJSON({
      version: 3,
      exportDate: date,
      foods,
      recipes,
      mealEntries,
      history,
      weightEntries,
      profile: profileData,
      settings: {
        offResultsLimit: parseInt(localStorage.getItem(OFF_LIMIT_KEY) ?? String(OFF_LIMIT_DEFAULT)),
      },
    }, `manger-${date}.json`)
  }

  async function readBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      // The file kept in Google Drive by the synchronization can be read too.
      const source = data?.app === 'manger' ? { ...data.tables, version: 3 } : data
      const tables = fromBackup(source)
      if (!SYNC_TABLES.some(t => tables[t].length)) throw new Error('aucune donnée Manger dans ce fichier')
      setBackup({ name: file.name, tables, present: SYNC_TABLES.filter(t => Array.isArray(source[t])), limit: source.settings?.offResultsLimit })
    } catch (err) {
      alert(`Erreur d'importation : ${err instanceof SyntaxError ? 'fichier illisible' : err instanceof Error ? err.message : 'fichier invalide'}`)
    }
  }

  async function restore(replace: boolean) {
    if (!backup) return
    if (replace && !window.confirm(isLinked()
      ? 'Effacer les données actuelles, ici et sur tes autres appareils, et les remplacer par ce fichier ?'
      : 'Effacer les données actuelles et les remplacer par ce fichier ?')) return
    try {
      if (replace) {
        await db.transaction('rw', SYNC_TABLES.map(t => db.table(t)), async () => {
          for (const t of backup.present) {
            await db.table(t).clear()
            await db.table(t).bulkAdd(backup.tables[t].map(r => ({ ...r, updatedAt: undefined })))
          }
        })
        if (typeof backup.limit === 'number') {
          const limit = Math.min(50, Math.max(5, backup.limit))
          localStorage.setItem(OFF_LIMIT_KEY, String(limit))
          setOffLimit(limit)
        }
      } else {
        await mergeBackup(backup.tables)
      }
      setBackup(null)
      toast(replace ? 'Données remplacées' : 'Sauvegarde ajoutée')
    } catch (err) {
      alert(`Erreur d'importation : ${err instanceof Error ? err.message : 'fichier invalide'}`)
    }
  }

  if (!profile) return <div className="p-4 text-gray-400">Chargement…</div>

  return (
    <div className="p-4 space-y-4 pb-8">
      <div className="flex items-center justify-between pt-2">
        <h1 className="page-title">Profil</h1>
        <button className="chip !min-h-11 !px-4" onClick={() => navigate('/help')}><CircleHelp size={18} /> Aide</button>
      </div>

      <SyncCard />

      {/* Personal data */}
      <div data-guide={needsLean ? undefined : 'goals'} className="card p-4 space-y-3">
        <h2 className="section-label">Données personnelles</h2>
        {example && <p className="text-sm text-gray-500">Remplis ces cases pour calculer tes besoins, ou saisis directement tes objectifs plus bas.</p>}

        <div className="grid gap-3" style={{ gridTemplateColumns: '3fr 2fr' }}>
          <div>
            <label className="text-[13px] font-medium text-gray-500">Date de naissance</label>
            <input type="date" className="field"
              value={form.birthDate ?? ''} onChange={e => update({ birthDate: e.target.value })} />
          </div>
          <div>
            <label className="text-[13px] font-medium text-gray-500">Genre</label>
            <select className="field"
              value={form.gender ?? ''} onChange={e => update({ gender: e.target.value as 'male' | 'female' })}>
              {!form.gender && <option value="" disabled>Choisir</option>}
              <option value="male">Homme</option>
              <option value="female">Femme</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[13px] font-medium text-gray-500">Poids actuel (kg)</label>
            <input type="number" inputMode="decimal" className="field"
              value={form.currentWeight ?? ''} onChange={e => update({ currentWeight: parseFloat(e.target.value) })} />
          </div>
          <div>
            <label className="text-[13px] font-medium text-gray-500">Poids de référence (kg)</label>
            <input type="number" inputMode="decimal" placeholder="masse maigre" className="field"
              value={form.targetWeight ?? ''} onChange={e => update({ targetWeight: parseFloat(e.target.value) })} />
          </div>
          <div className="col-span-2">
            <label className="text-[13px] font-medium text-gray-500">Taille (cm)</label>
            <input type="number" inputMode="numeric" className="field"
              value={form.height ?? ''} onChange={e => update({ height: parseInt(e.target.value) })} />
          </div>
        </div>

        <div>
          <label className="text-[13px] font-medium text-gray-500">Activité physique</label>
          <select className="field"
            value={form.activityLevel ?? 1.55} onChange={e => update({ activityLevel: parseFloat(e.target.value) })}>
            {ACTIVITY_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label} ({o.value})</option>
            ))}
          </select>
        </div>

        {age > 0 && <p className="text-xs text-gray-400">Âge calculé : {age} ans</p>}
      </div>

      {/* Results */}
      {needsActual && needsLean && (
        <div className="card p-4 space-y-3">
          <h2 className="section-label">Besoins calculés</h2>
          <p className="text-xs text-gray-400">
            Formule Mifflin-St Jeor × coefficient activité · P 15% · G 55/50% · L 30/35%. Estimation pour adultes, qui ne remplace pas un avis médical.
          </p>
          <div className="flex gap-3">
            <ResultCol
              label={`Poids réel (${w} kg)`}
              needs={needsActual}
              active={activeCol === 'actual'}
              onApply={() => applyGoals('actual')}
            />
            <ResultCol
              label={`Référence (${wLean} kg)`}
              needs={needsLean}
              active={activeCol === 'lean'}
              onApply={() => applyGoals('lean')}
            />
          </div>
        </div>
      )}

      {/* Manual goals override */}
      <div className="card p-4 space-y-3">
        <h2 className="section-label">Objectifs journaliers (modifiables)</h2>
        <div className="grid grid-cols-2 gap-3">
          {(['calories', 'proteins', 'carbs', 'fats'] as const).map(key => (
            <div key={key}>
              <label className="text-[13px] font-medium text-gray-500">
                {key === 'calories' ? 'Calories (kcal)' : key === 'proteins' ? 'Protéines (g)' : key === 'carbs' ? 'Glucides (g)' : 'Lipides (g)'}
              </label>
              <input type="number" inputMode="numeric"
                className="field"
                value={form.goals?.[key] ?? ''}
                placeholder={String(DEFAULT_GOALS[key])}
                onChange={e => update({ goals: { ...form.goals!, [key]: parseInt(e.target.value) } })} />
            </div>
          ))}
        </div>
      </div>

      <button
        data-guide={needsLean ? 'goals' : undefined}
        onClick={handleSave}
        className={`w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-semibold text-base transition-colors ${
          saved ? 'bg-green-100 text-green-700' : 'bg-accent text-on-accent'
        }`}
      >
        <Save size={16} />
        {saved ? 'Enregistré !' : 'Enregistrer'}
      </button>

      {/* Built-in products */}
      <div className="card p-4 space-y-3">
        <h2 className="section-label">Produits du commerce</h2>
        <p className="text-sm text-gray-500">
          {typeof base === 'string'
            ? (base === 'loading' ? 'Chargement…' : 'Les produits n’ont pas pu être chargés.')
            : `${base.products.length.toLocaleString('fr-FR')} produits inclus dans l’app, disponibles hors ligne. Base du ${new Date(base.date).toLocaleDateString('fr-FR')}.`}
        </p>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="off-limit" className="text-sm text-gray-500">Produits affichés par recherche</label>
          <input
            id="off-limit"
            type="number" inputMode="numeric" min="5" max="50"
            className="w-20 border border-gray-200 rounded-xl px-3 py-3 text-base text-center"
            value={offLimit}
            onChange={e => {
              const v = Math.min(50, Math.max(5, parseInt(e.target.value) || OFF_LIMIT_DEFAULT))
              setOffLimit(v)
              localStorage.setItem(OFF_LIMIT_KEY, String(v))
            }}
          />
        </div>
        {importedCount > 0 && (
          <>
            <p className="text-sm text-gray-500">
              L’ancienne base que tu avais importée ({importedCount.toLocaleString('fr-FR')} produits) ne sert plus et occupe de la place.
            </p>
            <button onClick={removeImported} disabled={removing} className="btn-secondary w-full disabled:opacity-60">
              {removing ? 'Suppression…' : 'Supprimer l’ancienne base'}
            </button>
          </>
        )}
        <p className="text-xs text-gray-400">
          Données <a className="underline" href="https://fr.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>, sous licence{' '}
          <a className="underline" href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">ODbL</a>.
        </p>
      </div>

      {/* Food index */}
      <div className="card p-4 space-y-3">
        <h2 className="section-label">Index des aliments</h2>
        <p className="text-xs text-gray-400">Consulter, modifier ou supprimer les aliments de la base locale.</p>
        <button
          onClick={() => navigate('/foods')}
          className="w-full flex items-center justify-center gap-2 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm font-medium text-gray-700 active:bg-gray-100 transition-colors"
        >
          <List size={15} /> Gérer l'index des aliments
        </button>
      </div>

      {/* Sync */}
      <div className="card p-4 space-y-3">
        <h2 className="section-label">Sauvegarde dans un fichier</h2>
        <p className="text-xs text-gray-400">
          Le fichier contient : index des aliments, recettes, repas, historique, poids, profil et réglages.
        </p>
        <div className="flex gap-3">
          <button onClick={handleExport}
            className="flex-1 flex items-center justify-center gap-2 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm font-medium text-gray-700 active:bg-gray-100 transition-colors">
            <Download size={15} /> Exporter
          </button>
          <label className="flex-1 flex items-center justify-center gap-2 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm font-medium text-gray-700 cursor-pointer active:bg-gray-100 transition-colors">
            <Upload size={15} /> Importer
            <input type="file" accept=".json" className="hidden" onChange={readBackup} />
          </label>
        </div>
        {backup && (
          <div className="rounded-2xl bg-green-50 p-4 space-y-3" role="status">
            <p className="text-sm font-semibold text-gray-800 break-all">{backup.name}</p>
            <p className="text-sm text-gray-500">{describe(backup.tables)}</p>
            <button onClick={() => restore(false)} className="btn-primary w-full">Ajouter à mes données</button>
            <p className="text-xs text-gray-400">Complète tes données. Ce que tu as modifié ou supprimé depuis cette sauvegarde est conservé tel quel.</p>
            <div className="flex justify-between text-sm font-semibold">
              <button onClick={() => restore(true)} className="py-2 text-red-500">Tout remplacer</button>
              <button onClick={() => setBackup(null)} className="py-2 text-gray-500">Annuler</button>
            </div>
          </div>
        )}
        <button onClick={handleErase} className="block mx-auto py-2 text-sm font-semibold text-red-500">Effacer les données de cet appareil</button>
      </div>
      <p className="text-center text-xs text-gray-400">Manger · v{APP_VERSION}</p>
      <p className="text-center text-xs text-gray-400">
        {[['presentation', 'Présentation'], ['confidentialite', 'Confidentialité'], ['conditions', 'Conditions']].map(([page, label], i) => (
          <span key={page}>{i > 0 && ' · '}<a className="underline inline-block py-2" href={`${import.meta.env.BASE_URL}${page}.html`}>{label}</a></span>
        ))}
      </p>
    </div>
  )
}
