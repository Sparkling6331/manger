import test from 'node:test'
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'

const json = path => JSON.parse(readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8'))
const CODES = ['en', 'es', 'de', 'it', 'pt']

// 'portion' and 'part' also come from stored labels, and T(label) shows them.
const DYNAMIC = /(?<![\w.])T\((?:c|entry|editingEntry|ing)\.portionLabel\)/g
const keys = new Set()
for (const file of globSync('src/**/*.{ts,tsx}')) {
  if (file.endsWith('i18n.ts')) continue
  const source = readFileSync(file, 'utf8').replace(DYNAMIC, '')
  const found = [...source.matchAll(/(?<![\w.])T\('((?:[^'\\]|\\.)*)'/g)]
  assert.equal(found.length, (source.match(/(?<![\w.<])T\(/g) ?? []).length, `${file}: T() needs a literal text`)
  for (const [, text] of found) keys.add(text.replace(/\\u00a0/g, '\u00a0').replace(/\\(.)/g, '$1'))
}
if (process.env.KEYS) console.log('KEYS' + JSON.stringify([...keys]))

const holes = text => (text.match(/\{\d\}/g) ?? []).sort().join()
for (const code of CODES) {
  test(`${code}: every text is translated, with the same values and button names`, () => {
    const words = json(`lang/${code}.json`)
    assert.deepEqual([...keys].filter(k => !words[k]), [], 'missing')
    assert.deepEqual(Object.keys(words).filter(k => !keys.has(k)), [], 'unused')
    for (const [fr, text] of Object.entries(words)) {
      assert.equal(holes(text), holes(fr), fr)
      for (const [, name] of fr.matchAll(/«[ \u00a0](.+?)[ \u00a0]»/g)) {
        if (words[name]) assert.ok(text.includes(words[name]), `"${words[name]}" missing from: ${text}`)
      }
    }
  })
}

test('translated foods exist in the seed, and stay distinct', () => {
  const seed = json('data/seed.json'), foods = json('lang/foods.json')
  const known = new Set([...seed.foods, ...seed.recipes].flatMap(f => [f.name, f.category]))
  for (const r of seed.recipes) for (const i of r.ingredients) known.add(i.name)
  for (const name of ['local', 'off', 'recipe']) known.add(name)
  assert.deepEqual(Object.keys(foods).filter(n => !known.has(n)), [])
  for (const [name, list] of Object.entries(foods)) assert.ok(list.length === 5 && list.every(Boolean), name)
  CODES.forEach((code, i) => {
    const seen = new Map()
    for (const f of seed.foods) {
      const shown = foods[f.name]?.[i] ?? f.name
      if (seen.has(shown) && seen.get(shown) !== f.name) assert.fail(`${code}: ${shown} = ${f.name} and ${seen.get(shown)}`)
      seen.set(shown, f.name)
    }
  })
})

// Public pages: the same in every language, section by section, with the same links.
test('public pages match in every language', () => {
  const year = html => html.match(/class="date">[^<]*(\d{4})</)?.[1]
  const day = html => html.match(/class="date">[^<]*?(\d{1,2})\D/)?.[1]
  const shape = html => [...html.replace(/<section lang="en"[\s\S]*?<\/section>/, '').match(/<main>[\s\S]*<\/main>/)[0]
    .replace(/<p class="date">[^<]*<\/p>/g, '').matchAll(/<(h1|h2|ul|li|p|a|strong|code)\b/g)].map(m => m[1]).join(' ')
  for (const page of ['presentation', 'confidentialite', 'conditions']) {
    const french = readFileSync(new globalThis.URL(`../public/${page}.html`, import.meta.url), 'utf8')
    for (const code of ['en', 'es', 'de', 'it', 'pt']) {
      const html = readFileSync(new globalThis.URL(`../public/${code}/${page}.html`, import.meta.url), 'utf8')
      assert.equal(shape(html), shape(french), `${code}/${page}`)
      assert.equal(day(html) + year(html), day(french) + year(french), `${code}/${page} : date`)
      assert.equal(html.match(/hreflang=/g).length, 12, `${code}/${page} : langues`)
    }
  }
})
