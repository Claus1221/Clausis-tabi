import { completedKanaList } from './kanaStats.js'
import { srsStageIndex } from './srs.js'
import { retiredKanaSet } from './learned.js'

// ─── Schwache Kana: sollen die Schrift-Werkzeuge im Üben-Tab aufgeklappt sein? ─
// Reine Funktion (kein React). Gelesen werden nur completedLessons und srs.
//
// Ein gelerntes Kana gilt als „wackelig“, solange seine Karte noch nicht über die
// Lernphase hinaus ist: kein Plan-Eintrag (noch nie eingeplant) oder Kenntnisstufe
// < 2 (Neu/Lernphase, Intervall unter 7 Tagen – lib/srs.js: SRS_STAGES). Wer ein Kana
// vergisst („Nochmal“), fällt über sm2 genau dorthin zurück; „heute vergessen“ ist
// damit schon erfasst, ohne ein eigenes Feld zu brauchen.
//
// Schwelle 30 %: Solange fast jedes dritte gelernte Zeichen noch wackelt, stolpert man
// beim Lesen fast jedes Wortes – dann lohnt der gezielte Zeichen-Drill (Erkennen,
// Hören, Tippen). Darunter reichen die höchstens 3 Kana-Stichproben je Wiederholung
// (lib/reviewPlan.js: MAX_KANA) und das Lesen in Wörtern; die Werkzeuge bleiben
// eingeklappt, aber jederzeit erreichbar.
// Mindestens 4 gelernte Kana: darunter kann „Erkennen“/„Hören“ gar keine Runde bauen
// (PracticeQuiz braucht 4 Zeichen für die Auswahl).
export const WEAK_KANA_SHARE = 0.3
export const WEAK_KANA_MIN = 4

// → { learned, weak, share, isWeak }
export function weakKanaInfo(progress) {
  const p = progress || {}
  const learned = completedKanaList(p.completedLessons || [])
  const srs = p.srs || {}
  // Stillgelegte Kana (lib/learned.js: isRetiredKana) liest man sicher in Wörtern –
  // sie gelten nie als wackelig, auch wenn ihre eigene Karte noch jung ist.
  const retired = retiredKanaSet(p)
  const weak = learned.filter(k => {
    if (retired.has(k)) return false
    const e = srs[k]
    return !e || e.due == null || srsStageIndex(e) < 2
  }).length
  const share = learned.length ? weak / learned.length : 0
  return {
    learned: learned.length,
    weak,
    share,
    isWeak: learned.length >= WEAK_KANA_MIN && share >= WEAK_KANA_SHARE,
  }
}
