import { completedKanaList } from './kanaStats.js'
import { learnedWordKanji, WORD_BY_KANJI } from '../data/words.js'
import { CHAPTER_WORD } from '../data/chapters.js'
import { KANA_DATA } from '../data/kana.js'
import { srsStageIndex } from './srs.js'
import { learnedChapterWords } from './chapters.js'
import { grammarKeys } from './grammarSrs.js'
import { sentenceKeysInPlay, lapsedCard } from './sentences.js'

// ─── Was gerade im Wiederholungs-Umlauf ist ──────────────────────────────────
// Alle SRS-Karten, die es zu diesem Fortschritt gibt: gelernte Kana, Wörter aus
// abgeschlossenen Blöcken, eingeführte Kapitel-Vokabeln und Wendungen, die aus
// einem freien Gespräch übernommen wurden (siehe useProgress: addPhrase) sowie
// je eine Karte pro gelerntem Grammatik-Thema (siehe grammarSrs.js) und die schon
// eingeplanten Satzkarten s:<id> (lib/sentences.js: sentenceKeysInPlay – ohne Eintrag
// gälte eine Satzkarte sofort als fällig; eingeplant wird gestaffelt in TabiApp.jsx).
//
// Eine Quelle für alle Stapel und Zähler: Üben, Reise-Banner und Fortschritts-
// Statistik müssen dieselbe Menge sehen, sonst zeigt die App unterschiedliche
// „fällig"-Zahlen an derselben Stelle.
// Ohne Doppelte: Fällt eine übernommene Wendung zufällig mit einem gelernten
// Wort zusammen, stünde dieselbe Karte sonst zweimal im Stapel.
export function learnedItems(progress) {
  const p = progress || {}
  return [...new Set([
    ...completedKanaList(p.completedLessons || []),
    ...learnedWordKanji(p.completedWordBlocks || []),
    ...learnedChapterWords(p),
    ...Object.keys(p.extraPhrases || {}),
    ...grammarKeys(p),
    ...sentenceKeysInPlay(p),
  ])]
}

// ─── Stilllegung von Kana-Karten (Lernlogik E: „Kana treten zurück“) ──────────
// Ein Kana, das man sicher liest, braucht keine eigene Karteikarte mehr – es wird über
// die Wörter weiter geübt. Stillgelegt ist ein Kana-Schlüssel, wenn
//   • seine eigene Karte mindestens „Gefestigt“ ist (srsStageIndex ≥ 3), ODER
//   • das Zeichen in ≥ 3 Wort-/Kapitelkarten mit Stufe ≥ 2 („Vertraut“) vorkommt –
//     gezählt über die Lesung der Karte (Wort-Lexikon: kana, Kapitel-Vokabel: reading).
//     ゛/゜ zählen zum Grundzeichen (が übt か mit, NFD-Zerlegung).
// Verwechslungspaare (シ/ツ, ソ/ン, ぬ/め, る/ろ, わ/れ/ね) bleiben immer im Stapel.
// Ebenso ein Kana, dessen eigene Karte gerade mit „Nochmal“ zurückgefallen ist (offene
// Auffrischung, sentences.js: lapsedCard): Wer es eben nicht lesen konnte, bekommt die
// Wiederholung – erst nach der bestandenen Auffrischung greifen die Regeln wieder.
//
// Reiner LESE-Filter: srs-Einträge werden nie gelöscht oder umgeschrieben. Fällt eine
// Wortkarte zurück (oder die eigene Karte), ist das Kana sofort wieder im Umlauf.
// Wirkung: lib/reviewPlan.js (rankDueCards → alle Decks und Fällig-Zähler),
// lib/weakKana.js und lib/today.js (stationCardSummary). Die Schrift-Werkzeuge im
// Üben-Tab und „Fleiß“ üben weiter alle Kana (freiwillig).
export const CONFUSABLE_KANA = new Set([...'シツソンぬめるろわれね'])
export const RETIRE_STAGE = 3
export const RETIRE_WORDS = 3
export const RETIRE_WORD_STAGE = 2

// Lesung einer Wort-/Kapitelkarte (sonst null).
function cardReading(key) {
  return WORD_BY_KANJI[key]?.kana ?? CHAPTER_WORD[key]?.reading ?? null
}

// Zeichen → Zahl der Wort-/Kapitelkarten mit Stufe ≥ RETIRE_WORD_STAGE, deren Lesung es
// enthält (jede Karte zählt je Zeichen einmal).
export function kanaWordSupport(progress) {
  const counts = new Map()
  for (const [key, entry] of Object.entries(progress?.srs || {})) {
    if (srsStageIndex(entry) < RETIRE_WORD_STAGE) continue
    const reading = cardReading(key)
    if (!reading) continue
    for (const ch of new Set(reading.normalize('NFD'))) counts.set(ch, (counts.get(ch) || 0) + 1)
  }
  return counts
}

// Ist die Kana-Karte `key` stillgelegt? `support` (optional) = kanaWordSupport(progress),
// damit Aufrufer mit vielen Schlüsseln nur einmal zählen.
export function isRetiredKana(key, progress, support) {
  if (!KANA_DATA[key] || CONFUSABLE_KANA.has(key)) return false
  const own = progress?.srs?.[key]
  if (lapsedCard(own)) return false
  if (srsStageIndex(own) >= RETIRE_STAGE) return true
  return ((support || kanaWordSupport(progress)).get(key) || 0) >= RETIRE_WORDS
}

// Alle gelernten Kana, die gerade stillgelegt sind.
export function retiredKanaSet(progress) {
  const p = progress || {}
  const support = kanaWordSupport(p)
  return new Set(completedKanaList(p.completedLessons || []).filter(k => isRetiredKana(k, p, support)))
}
