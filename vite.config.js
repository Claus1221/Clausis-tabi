import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const BASE = '/Clausis-tabi/'

// Versionsinfos zur Build-Zeit ermitteln (für die Versionsanzeige in der App).
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)))
let commitHash = 'dev'
try { commitHash = execSync('git rev-parse --short HEAD').toString().trim() } catch { /* kein git → 'dev' */ }
const buildTime = new Date().toISOString()

export default defineConfig({
  base: BASE,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_HASH__: JSON.stringify(commitHash),
    __BUILD_TIME__: JSON.stringify(buildTime),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Tabi – Japanisch lernen',
        short_name: 'Tabi',
        description: 'Japanisch für Reisende – Hiragana, Katakana & Überlebensphrasen',
        lang: 'de',
        theme_color: '#DA4A38',
        background_color: '#EFEBE0',
        display: 'standalone',
        orientation: 'portrait',
        start_url: BASE,
        scope: BASE,
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        // audio/manifest.json darf NICHT in den Precache: dort wäre es an den
        // Service-Worker-Stand des Geräts gepinnt. Ein veraltetes Manifest zeigt
        // nach einer Audio-Regenerierung auf gelöschte Dateinamen-Hashes → 404 →
        // die App fällt für jedes Wort auf die System-TTS zurück (so geschehen
        // Juli 2026, Raten-Umstellung). Stattdessen unten NetworkFirst.
        globIgnores: ['audio/manifest.json', 'audio-ne/manifest.json'],
        navigateFallback: `${BASE}index.html`,
        // ACHTUNG: urlPattern-Funktionen werden als STRING in die sw.js
        // serialisiert – sie dürfen KEINE Variablen aus dieser Config-Datei
        // einfangen (BASE o. ä. gibt es im Worker nicht → ReferenceError, die
        // Route greift nie). Deshalb self-contained über self.location.origin.
        runtimeCaching: [
          // Audio-Manifest: immer frisch vom Netz (unabhängig vom Alter der
          // App-Hülle); nur offline kommt die zuletzt gesehene Kopie.
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.endsWith('/audio/manifest.json'),
            handler: 'NetworkFirst',
            options: { cacheName: 'tabi-audio-manifest', networkTimeoutSeconds: 4 },
          },
          // Die ~1100 Studio-MP3s (public/audio) NICHT vorab in den Cache laden –
          // das würde die PWA-Installation aufblähen. Stattdessen: einmal gehört →
          // dauerhaft offline verfügbar (CacheFirst; Audio ändert sich nie, bei
          // Stimm-/Raten-Wechsel ändern sich die Dateinamen-Hashes). maxEntries muss über der Dateizahl liegen,
          // sonst fliegen gehörte Aufnahmen wieder aus dem Cache.
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/audio/') && url.pathname.endsWith('.mp3'),
            handler: 'CacheFirst',
            options: { cacheName: 'tabi-audio', expiration: { maxEntries: 2500 } },
          },
          // Nepali (Yatra): eigene Regeln, denn die MP3-Regel oben prüft
          // includes('/audio/') und greift für '/audio-ne/' nicht. Gleiche
          // Gründe: Manifest immer frisch (NetworkFirst), MP3s einmal gehört →
          // offline (CacheFirst).
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.endsWith('/audio-ne/manifest.json'),
            handler: 'NetworkFirst',
            options: { cacheName: 'yatra-audio-manifest', networkTimeoutSeconds: 4 },
          },
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes('/audio-ne/') && url.pathname.endsWith('.mp3'),
            handler: 'CacheFirst',
            options: { cacheName: 'yatra-audio', expiration: { maxEntries: 1000 } },
          },
        ],
      },
    }),
  ],
  build: {
    // Vendor-Code in eigene, langlebig cachebare Chunks (Firebase ist mit Abstand
    // die groesste Abhaengigkeit). Die Screens splittet Vite via React.lazy selbst.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('firebase') || id.includes('@firebase')) return 'vendor-firebase'
            if (id.includes('/react') || id.includes('/scheduler')) return 'vendor-react'
          }
        },
      },
    },
  },
})
