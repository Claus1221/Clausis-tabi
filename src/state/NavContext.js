import { createContext } from 'react'

// Navigation für Abschluss-Bildschirme (<NextStep>, components/JourneyNext.jsx).
// go(action) führt eine Aktion aus lib/today.js: nextAction aus – TabiApp stellt das
// bereit (Tab-Wechsel, einmalige Aktion für Reise bzw. Üben; ein offenes Vollbild-Overlay
// schließt sich dabei). Ohne Provider (Tests, andere Kurse) ist go null: Die Abschlüsse
// zeigen dann nur ihren gewohnten „Fertig“-Knopf.
export const NavCtx = createContext({ go: null })

// Wohin führt eine Aktion aus nextAction? → 'ueben' | 'reise' | null (kein Ziel).
//   'review' → Üben (die eine Wiederholung); 'comeback' · 'next' · 'practice' · 'talk' · 'check' → Reise,
//   dort ausgeführt wie der Klick im Heute-Kopf; 'rest' → nichts.
export function navTarget(a) {
  if (!a || !a.action || a.action === 'rest') return null
  return a.action === 'review' ? 'ueben' : 'reise'
}
