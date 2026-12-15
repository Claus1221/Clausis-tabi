import { PATH } from '../data/path.js'
import { STAGE_BY_ID } from '../data/stages.js'
import { LESSONS } from '../data/kana.js'
import { localDate } from '../useProgress.js'
import { etappeProgress } from './path.js'
import { worldsOf, etappeKey, freshEtappeStatus } from './comeback.js'
import { sentenceById, sentenceSay } from './sentences.js'
import { stageStamps, isStamped } from './stageCheck.js'

// ─── „Mein Japanisch“: was schon sitzt, und wo der Rest kommt ────────────────
// Reine Funktionen (kein React) für screens/meinjapanisch.jsx.

// Kann-Liste: alle Etappen, in denen schon mindestens eine Pflicht-Station erledigt ist –
// mit Kann-Satz und Beispielsatz aus data/stages.js. Der Kann-Satz ist erst bei 'gestempelt'
// eine Aussage; bei 'unterwegs' (evtl. erst ein Kana-Trittstein erledigt) zeigt ihn der
// Screen als Ziel. Noch nicht begonnene fehlen bewusst:
// Die Liste heißt „Was du schon kannst“, den Rest zeigt die Reise.
//   status    'gestempelt' (lib/stageCheck.js: stageStamps – Check bestanden oder schon vor
//             Einführung der Checks fertig) | 'bereit' (alle Pflicht-Stationen erledigt, der
//             Stempel wartet auf der Reise) | 'unterwegs'
//   refresh   der Kurz-Test der laufenden Rückkehr hat die Welt als „auffrischen“
//             markiert (lib/comeback.js: freshEtappeStatus)
//   canDo, canDoJp, canDoSay  Kann-Satz, Beispielsatz und sein Sprechtext (null ohne Etappe)
// → [{ key, world, sub, done, total, status, refresh, canDo, canDoJp, canDoSay }]
export function canDoList(progress, { path = PATH, today = localDate(), settings = progress?.settings } = {}) {
  const stamps = stageStamps(progress, settings, { path, today })
  const fresh = freshEtappeStatus(progress || {}, today)
  const keyAt = new Map(worldsOf(path).map(w => [w.start, w.key]))
  return etappeProgress(path, progress || {})
    .filter(w => w.done > 0)
    .map(w => {
      const key = keyAt.get(w.start) ?? etappeKey(w)
      const stage = STAGE_BY_ID[w.etappe]
      return {
        key, world: w.world, sub: w.sub, done: w.done, total: w.total,
        status: isStamped(stamps[key]) ? 'gestempelt' : stamps[key] === 'ready' ? 'bereit' : 'unterwegs',
        refresh: isStamped(stamps[key]) ? stamps[key] === 'faded' : fresh[key] === 'auffrischen',
        canDo: stage?.canDo || null,
        canDoJp: stage?.canDoJp || null,
        canDoSay: stage ? sentenceSay(sentenceById(stage.canDoSentence)) : null,
      }
    })
}

// Welt-Name je Station: 'word:wb1' → '富士'. Für den Hinweis „kommt auf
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
