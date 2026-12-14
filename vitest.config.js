import { defineConfig } from 'vitest/config'

// Eigene, schlanke Test-Konfiguration getrennt von vite.config.js (PWA-Plugin,
// Git-Hash-Ermittlung u. ä. sind für reine Logik-Tests irrelevant und sollen den
// Testlauf nicht beeinflussen können). Reine Funktionslogik → kein DOM nötig.
export default defineConfig({
  // Für Render-Tests von .jsx-Komponenten (react-dom/server): automatische JSX-
  // Runtime wie im Vite-Build, damit kein `import React` nötig ist.
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
  },
})
