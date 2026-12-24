import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

const dateOf = (file: string) => readFileSync(`public/${file}`, 'utf8').slice(0, 10)
const products = dateOf('products.txt')
// One product file per language; `products` alone, the French one, is what versions before 2.12 read.
const productDates = Object.fromEntries([['fr', products],
  ...['en', 'es', 'de', 'it', 'pt'].map(code => [code, dateOf(`products-${code}.txt`)])])

export default defineConfig({
  base: '/manger/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    {
      // Read by src/update.ts to find out that a newer version, or newer products, are online.
      name: 'version-file',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version, products, productDates }) })
      },
    },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Manger – Suivi alimentaire',
        short_name: 'Manger',
        description: 'Suivi des repas, des macros et du poids',
        theme_color: '#103d39',
        background_color: '#f8f9f4',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/manger/',
        icons: [
          { src: '/manger/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
          { src: '/manger/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/manger/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2}'],
        // The public pages are always read online, so that they are never out of date.
        globIgnores: ['version.json', 'presentation.html', 'confidentialite.html', 'conditions.html', '{en,es,de,it,pt}/*.html', 'pages.css', 'logo-120.png'],
        navigateFallbackDenylist: [/\.html$/],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
})
