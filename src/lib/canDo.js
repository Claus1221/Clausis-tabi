import { PATH } from '../data/path.js'
import { LESSONS } from '../data/kana.js'
import { localDate } from '../useProgress.js'
import { etappeProgress } from './path.js'
import { worldsOf, etappeKey, freshEtappeStatus } from './comeback.js'

// ─── „Mein Japanisch“: was schon sitzt, und wo der Rest kommt ────────────────
// Reine Funktionen (kein React) für screens/meinjapanisch.jsx.

// Kann-Liste: alle Welten, in denen schon mindestens eine Pflicht-Station erledigt ist
// (vorerst nach Welten aus PATH; Etappen kommen mit Schritt 10/11).
//   status    'gestempelt' (alle Pflicht-Stationen erledigt) | 'unterwegs'
//   refresh   der Kurz-Test der laufenden Rückkehr hat die Welt als „auffrischen“
//             markiert (lib/comeback.js: freshEtappeStatus)
// → [{ key, world, sub, done, total, status, refresh }]
export function canDoList(progress, { path = PATH, today = localDate() } = {}) {
  const fresh = freshEtappeStatus(progress || {}, today)
  const keyAt = new Map(worldsOf(path).map(w => [w.start, w.key]))
  return etappeProgress(path, progress || {})
    .filter(w => w.done > 0)
    .map(w => {
      const key = keyAt.get(w.start) ?? etappeKey(w)
      return {
        key, world: w.world, sub: w.sub, done: w.done, total: w.total,
        status: w.done >= w.total ? 'gestempelt' : 'unterwegs',
        refresh: fresh[key] === 'auffrischen',
      }
    })
}

// Welt-Name je Station: 'word:wb1' → 'ひらがな・三 & 文の基本'. Für den Hinweis „kommt auf
// der Reise · <Welt>“ beim Nachschlagen.
export function worldOfStation(path = PATH) {
  const out = {}
  for (const w of worldsOf(path)) for (const n of w.nodes) out[`${n.type}:${n.id}`] = w.world
  return out
}

// Welt-Name je Kana-Zeichen (über die Kana-Lektion, die es einführt).
export function worldOfKana(path = PATH) {
  const byStation = worldOfStation(path)
  const out = {}
  for (const l of LESSONS) {
    const world = byStation[`kana:${l.id}`]
    if (!world) continue
    for (const ch of l.kana) if (!(ch in out)) out[ch] = world
  }
  return out
}
