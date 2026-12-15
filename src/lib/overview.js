import { PATH } from '../data/path.js'
import { STAGE_BY_ID } from '../data/stages.js'
import { etappeProgress, nextOpenIndex } from './path.js'
import { sentenceById, sentenceSay } from './sentences.js'
import { stageStamps, checkNodeOf } from './stageCheck.js'

// ─── Etappen-Übersicht: Daten für die Karte mit den zehn Stempeln ────────────
// Rein, ohne React. Anzeige: components/reise/JourneyOverview.jsx.

// Zeichenfläche der Übersicht (SVG viewBox); x/y aus data/stages.js sind Prozent davon.
export const VIEW = { W: 360, H: 520 }
export const stagePoint = s => [(s.x / 100) * VIEW.W, (s.y / 100) * VIEW.H]

// → { stages: [{ id, stage, start (Pfad-Index der Überschrift), done, total, stars, stamp,
//               state, checkNode, say }], current (Index der Etappe mit der nächsten Station;
//     alles erledigt: die letzte) }
//   stamp  lib/stageCheck.js: stageStamps
//   state  'current' | 'done' (Pflicht-Stationen komplett) | 'started' | 'locked'
export function overviewStages(progress, settings, { path = PATH, starsOf, today } = {}) {
  const p = progress || {}
  const stamps = stageStamps(p, settings, { path, ...(today ? { today } : {}) })
  const list = etappeProgress(path, p, starsOf).filter(e => STAGE_BY_ID[e.etappe])
  const next = nextOpenIndex(path, p)
  const current = next < path.length ? list.reduce((k, e, j) => (e.start < next ? j : k), 0) : list.length - 1
  return {
    current,
    stages: list.map((e, j) => {
      const stage = STAGE_BY_ID[e.etappe]
      const complete = e.total > 0 && e.done >= e.total
      return {
        id: stage.id, stage, start: e.start, done: e.done, total: e.total, stars: e.stars,
        stamp: stamps[stage.id] || 'none',
        state: complete ? 'done' : j === current ? 'current' : e.done > 0 ? 'started' : 'locked',
        checkNode: checkNodeOf(stage.id, path),
        say: sentenceSay(sentenceById(stage.canDoSentence)),
      }
    }),
  }
}

// Rückweg im Wiedereinstieg („Kurz zurück, dann weiter“): die letzten ein bis zwei begonnenen
// Etappen vor der aktuellen, als Indizes von der nächsten zur ferneren.
export function detourStages({ stages, current }, n = 2) {
  const out = []
  for (let i = current - 1; i >= 0 && out.length < n; i--) if (stages[i].done > 0) out.push(i)
  return out
}

// Geschwungener Wegabschnitt zwischen zwei Punkten; bend = Ausbuchtung quer zur Strecke.
export function legPath([x1, y1], [x2, y2], bend = 0) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1
  const cx = (x1 + x2) / 2 - ((y2 - y1) / len) * bend
  const cy = (y1 + y2) / 2 + ((x2 - x1) / len) * bend
  const r = v => Math.round(v * 10) / 10
  return `M${r(x1)},${r(y1)} Q${r(cx)},${r(cy)} ${r(x2)},${r(y2)}`
}
