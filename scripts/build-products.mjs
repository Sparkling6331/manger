// Builds the products shipped with the app, one file per language of the interface:
//   node --experimental-strip-types scripts/build-products.mjs [file.csv.gz]        public/products.txt, French
//   node --experimental-strip-types scripts/build-products.mjs es products-export/es.csv.gz   public/products-es.txt
// Without a file, the French export of Open Food Facts is read as a stream (1.4 GB). The other languages come
// from scripts/export-products.py. Keeps the products that people scan the most, once each.
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { pipeline, Readable } from 'node:stream'
import { createGunzip } from 'node:zlib'
import { fromOff, nameKey } from '../src/foodSearch.ts'

const URL = 'https://static.openfoodfacts.org/data/fr.openfoodfacts.org.products.csv.gz'
const lang = /^[a-z]{2}$/.test(process.argv[2]) ? process.argv[2] : 'fr'
const file = process.argv[lang === 'fr' ? 2 : 3]
const KEEP = lang === 'fr' ? 60_000 : 30_000
const OUTPUT = new globalThis.URL(`../public/products${lang === 'fr' ? '' : `-${lang}`}.txt`, import.meta.url)

function stop(reason) {
  console.error(`Base left unchanged: ${reason}`)
  process.exit(1)
}

async function open() {
  if (file) return createReadStream(file)
  if (lang !== 'fr') stop('this language needs the file of scripts/export-products.py')
  const res = await fetch(URL)
  if (!res.ok) stop(`download refused (${res.status})`)
  return Readable.fromWeb(res.body)
}
const unzipped = createGunzip()
pipeline(await open(), unzipped, error => { if (error) stop(`download cut (${error.message})`) })
const lines = createInterface({ input: unzipped, crlfDelay: Infinity })

const COLUMNS = ['product_name', 'brands', lang === 'fr' ? 'countries_tags' : 'scans', 'unique_scans_n', 'energy-kcal_100g', 'proteins_100g', 'carbohydrates_100g', 'fat_100g']
let at
const found = []
for await (const line of lines) {
  const cols = line.split('\t')
  if (!at) {
    at = COLUMNS.map(c => cols.indexOf(c))
    if (at.includes(-1)) stop('the export has changed format')
    continue
  }
  const [name, brands, countries, scans, ...values] = at.map(i => cols[i] ?? '')
  if (lang === 'fr' && !countries.includes('en:france') || !(+scans > 0) || name.trim().length < 2 || values.some(v => v === '')) continue
  const [kcal, proteins, carbs, fats] = values.map(Number)
  // Entries whose calories do not follow from their nutrients are typing mistakes (kJ, per portion...).
  const expected = 4 * proteins + 4 * carbs + 9 * fats
  if (!(kcal >= 0 && kcal <= 900) || [proteins, carbs, fats].some(v => !(v >= 0)) || proteins + carbs + fats > 102) continue
  // Fibre and polyols blur the sum a little; drinks with alcohol have energy but almost no nutrients.
  const alcohol = expected < 60 && kcal > expected && kcal <= 300
  if (!alcohol && Math.abs(kcal - expected) > Math.max(60, 0.35 * expected)) continue
  const one = v => Math.round(v * 10) / 10
  found.push(fromOff({ name, brands, calories: Math.round(kcal), proteins: one(proteins), carbs: one(carbs), fats: one(fats) }, +scans))
}

found.sort((a, b) => b.popularity - a.popularity)
const seen = new Map()
const kept = []
for (const c of found) {
  // Brands are told apart here; the search itself hides the ones that make no difference.
  const key = `${nameKey(c)}|${c.name.match(/\(([^)]*)\)$/)?.[1].toLowerCase() ?? ''}`
  const same = seen.get(key) ?? []
  if (same.some(k => Math.abs(k - c.calories) <= Math.max(5, 0.05 * k))) continue
  seen.set(key, [...same, c.calories])
  kept.push(c)
  if (kept.length === KEEP) break
}
const rows = kept.map(c => [c.name.slice(0, 90), c.calories, c.proteins, c.carbs, c.fats, c.popularity].join('\t'))

// Refuse a result that does not look like the previous one.
const before = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8').trim().split('\n').slice(1) : []
if (kept.length < 0.9 * (before.length || 5_000)) stop(`only ${kept.length} products`)
const previous = before.slice(0, 5000).map(l => l.split('\t')[0])
const names = new Set(rows.map(r => r.split('\t')[0]))
const common = previous.filter(n => names.has(n)).length / previous.length
if (previous.length && common < 0.6) stop(`only ${Math.round(common * 100)}% of the best known products are still there`)

writeFileSync(OUTPUT, [new Date().toISOString().slice(0, 10), ...rows].join('\n') + '\n')
console.log(`${lang}: ${found.length} usable, ${kept.length} kept, fewest scans: ${kept.at(-1)?.popularity}`)
