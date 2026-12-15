import { CHAPTERS, CHAPTER_BY_ID, CHAPTER_WORD } from '../data/chapters.js'
import { WORD_BY_KANJI } from '../data/words.js'
import { srsStageIndex, currentStageIndex } from './srs.js'

// Vokabel-Schlüssel für die Satz-Tipp-Schwelle: Wort-Kanji + Kapitel-Wörter
// (Partikeln/Kana zählen nicht – nur „echte" Vokabeln entscheiden über Tippen).
const SENTENCE_VOCAB = [...Object.keys(WORD_BY_KANJI), ...Object.keys(CHAPTER_WORD)]

// Soll ein Satz getippt werden (statt aus Bausteinen gebaut)? Ja, sobald ALLE im
// Satz erkannten Vokabeln Stufe „Gefestigt" (≥ 4 Sterne, srsStageIndex ≥ 3)
// erreicht haben – dann wird Wiedererkennen zur aktiven Produktion (Tippen). Es zählt die
// Stufe von heute (currentStageIndex): Nach langer Pause wird erst wieder gebaut.
export function shouldTypeSentence(answerStr, progress, today) {
  const srs = (progress && progress.srs) || {}
  const present = SENTENCE_VOCAB.filter(k => answerStr.includes(k))
  if (!present.length) return false
  return present.every(k => currentStageIndex(srs[k], today) >= 3)
}

// SRS-fähige Schlüssel eines Kapitels = seine eingeführten Vokabeln (eindeutig).
export function chapterSrsKeys(chapter) {
  return [...new Set(chapter.steps.filter(s => s.kind === 'intro').map(s => s.jp))]
}
// Kapitel-Wörter, die dieser Spieler noch NIE gesehen hat (kein SRS-Eintrag) –
// z. B. weil dem Kapitel nachträglich Vokabeln hinzugefügt wurden, nachdem es
// schon abgeschlossen war. Für diese Wörter fehlt die Bild+Audio-Einführung.
export function newChapterWords(chapter, progress) {
  const srs = progress.srs || {}
  return chapterSrsKeys(chapter).filter(k => !srs[k])
}
// Das Gegenstück für die Wiederholungs-Stapel (Üben-Tab, fällig-Zähler,
// Kenntnisstand): Vokabeln erlebter Kapitel, die WIRKLICH eingeführt wurden
// (SRS-Eintrag vorhanden). Nachträglich ergänzte Wörter ohne Einführung bleiben
// draußen, bis Kapitel-Übung oder Replay sie eingeführt und eingeplant hat –
// sonst stünden nie gezeigte Wörter unvermittelt im Quiz.
export function learnedChapterWords(progress) {
  const srs = progress.srs || {}
  return [...new Set(
    (progress.completedChapters || [])
      .flatMap(id => { const c = CHAPTER_BY_ID[id]; return c ? chapterSrsKeys(c) : [] }),
  )].filter(k => srs[k])
}
// Aktueller (Live-)Sterne-Stand aus dem SRS, 0 = noch nicht abgeschlossen.
// Schnitt über ALLE Kapitel-Vokabeln (fehlende Karte zählt als Stufe „Neu").
export function chapterStarsLive(chapter, progress) {
  if (!(progress.completedChapters || []).includes(chapter.id)) return 0
  const keys = chapterSrsKeys(chapter)
  if (!keys.length) return 1
  const srs = progress.srs || {}
  const avg = keys.reduce((a, k) => a + srsStageIndex(srs[k]), 0) / keys.length
  return Math.min(5, Math.max(1, 1 + Math.round(avg)))
}
// Höchststand fürs Anzeigen: nie unter den gespeicherten Bestwert fallen.
export function chapterStarsShown(chapter, progress) {
  return Math.max((progress.chapterStars || {})[chapter.id] || 0, chapterStarsLive(chapter, progress))
}
// Sind die Sterne verblasst? Der Bestwert bleibt als Trophäe stehen; blass gezeichnet wird er,
// wenn mindestens die Hälfte der eingeplanten Kapitel-Wörter stark überfällig ist
// (lib/srs.js: currentStageIndex). Ein paar Wiederholungen bringen den Glanz zurück.
export function chapterStarsFaded(chapter, progress, today) {
  if (!(progress.completedChapters || []).includes(chapter.id)) return false
  const srs = progress.srs || {}
  const keys = chapterSrsKeys(chapter).filter(k => srs[k]?.due)
  const faded = keys.filter(k => currentStageIndex(srs[k], today) < srsStageIndex(srs[k]))
  return faded.length > 0 && faded.length * 2 >= keys.length
}
// Live-Sterne aller Kapitel (für die Höchststand-Synchronisation).
export function computeAllChapterStars(progress) {
  const out = {}
  CHAPTERS.forEach(c => { const s = chapterStarsLive(c, progress); if (s > 0) out[c.id] = s })
  return out
}

// ─── Schwache Kapitel ────────────────────────────────────────────────────────
// Erlebte Kapitel, deren Wörter noch nicht „halbwegs sitzen" (unter 2 Sternen),
// schwächste zuerst. Der Heute-Kopf nutzt die Liste (lib/today.js: nextAction): Ist die Tagesportion an neuen Hauptstationen erreicht, der
// Tagesumfang geschafft und hat ein schwaches Kapitel noch fällige Karten, empfiehlt er
// „Festigen: <Kapitel>“ – als Empfehlung, nie als Sperre.
export function weakChapterList(progress) {
  return (progress.completedChapters || [])
    .map(id => CHAPTER_BY_ID[id])
    .filter(c => c && chapterStarsShown(c, progress) < 2)
    .sort((a, b) => chapterStarsShown(a, progress) - chapterStarsShown(b, progress))
}

// ─── Kapitel-Ablauf mit „Nochmal“-Block ──────────────────────────────────────
// Fehler haben Folgen: Was beim ersten Versuch daneben ging, kommt am Kapitelende
// noch einmal – höchstens RETRY_MAX Schritte (die ersten falschen), damit das Ende
// kein zweites Kapitel wird. Erst danach kommt der Abschluss. Die Sterne berührt das
// nicht: Sie messen den Wiederholungsplan (chapterStars), nicht die Antworten im Kapitel.
// Reiner Zustand (screens/reise.jsx: ChapterPlayer hält ihn in useState):
//   { round: 'main' | 'retry', step, missed, retry, pos, finished }
export const RETRY_MAX = 3

export function chapterFlowStart() {
  return { round: 'main', step: 0, missed: [], retry: [], pos: 0, finished: false }
}

// Index des Schritts, der gerade gespielt wird (im Nochmal-Block aus `retry`).
export function chapterFlowStep(state) {
  return state.round === 'retry' ? state.retry[state.pos] : state.step
}

// Antwort auf den aktuellen Schritt melden. Nur der ERSTE Versuch in der ersten Runde
// zählt – im Nochmal-Block wird nichts mehr gesammelt.
export function chapterFlowAnswer(state, ok) {
  if (ok || state.round !== 'main' || state.finished || state.missed.includes(state.step)) return state
  return { ...state, missed: [...state.missed, state.step] }
}

// Weiter. Am Ende der ersten Runde: Nochmal-Block, falls etwas daneben ging, sonst fertig.
export function chapterFlowAdvance(state, total) {
  if (state.finished) return state
  if (state.round === 'main') {
    if (state.step < total - 1) return { ...state, step: state.step + 1 }
    const retry = state.missed.slice(0, RETRY_MAX)
    return retry.length ? { ...state, round: 'retry', retry, pos: 0 } : { ...state, finished: true }
  }
  if (state.pos < state.retry.length - 1) return { ...state, pos: state.pos + 1 }
  return { ...state, finished: true }
}

// Ist der aktuelle Schritt der letzte vor dem Abschluss? (Knopftext „… abschließen“)
// In der ersten Runde nur, wenn bisher nichts daneben ging – sonst folgt ja noch der Block.
export function chapterFlowIsLast(state, total) {
  if (state.round === 'retry') return state.pos === state.retry.length - 1
  return state.step === total - 1 && !state.missed.length
}
