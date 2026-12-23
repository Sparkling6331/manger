import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

const products = readFileSync('public/products.txt', 'utf8').slice(0, 10)

export default defineConfig({
  base: '/manger/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    {
      // Read by src/update.ts to find out that a newer version, or newer products, are online.
      name: 'version-file',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version, products }) })
      },
    },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Manger – Suivi alimentaire',
        short_name: 'Manger',
        description: 'Suivi journalier de mes prises alimentaires',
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
        globIgnores: ['version.json'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
})
