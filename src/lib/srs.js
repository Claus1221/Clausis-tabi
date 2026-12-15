import { C } from '../theme.js'
import { KANA_DATA } from '../data/kana.js'
import { WORD_BY_KANJI } from '../data/words.js'
import { CHAPTER_WORD } from '../data/chapters.js'
import { SRS_STAGE_BOUNDS, elapsedDays, localDate } from '../useProgress.js'
import { isGrammarKey, topicForKey } from './grammarSrs.js'
import { isSentenceKey, sentenceInfo } from './sentences.js'

// Anzeige-Infos für eine SRS-Karte (Kana, Wort-Kanji, eine aus einem freien
// Gespräch übernommene Wendung oder ein Grammatik-Thema). `extra` ist
// progress.extraPhrases – ohne das Argument verhält sich die Funktion wie bisher.
// `de` (nur bei Wörtern/Wendungen): die reine deutsche Bedeutung – Grundlage der
// Abfragerichtung Deutsch → Japanisch (cardDirection unten).
export function srsItemInfo(key, extra) {
  // Grammatik-Karten sehen anders aus als Vokabelkarten: vorne steht kein Wort,
  // sondern eine Aufgabe (siehe components/grammarDrill.jsx).
  if (isGrammarKey(key)) {
    const topic = topicForKey(key)
    return { reading: topic?.glyph, sub: topic?.title, isWord: false, isGrammar: true, topic }
  }
  // Satzkarten (s:<id>, lib/sentences.js): keine Karteikarte mit Schrift vorne, sondern
  // eine Aufgabe in drei Formaten (components/SentenceCard.jsx). `sentence` = Anzeige-Infos;
  // fehlt der Satz (unbekannte ID), bleibt alles leer statt „undefined“.
  if (isSentenceKey(key)) {
    const s = sentenceInfo(key)
    return s
      ? { reading: s.kana, sub: s.de, isWord: false, isSentence: true, de: s.de, sentence: s }
      : { reading: '', sub: '', isWord: false, isSentence: true, sentence: null }
  }
  const w = WORD_BY_KANJI[key]
  if (w) return { reading: w.kana, sub: `${w.romaji} · ${w.de}`, isWord: true, de: w.de }
  const cw = CHAPTER_WORD[key]   // Kapitel-Vokabel (nicht im Wort-Lexikon)
  if (cw) return { reading: cw.reading, sub: cw.de, isWord: true, de: cw.de }
  const ph = extra?.[key]        // Wendung aus einem Gespräch
  if (ph) return { reading: ph.kana || key, sub: ph.de, isWord: true, fromTalk: true, de: ph.de }
  const d = KANA_DATA[key]
  return { reading: d?.romaji, sub: d?.tip, isWord: false }
}

// Bewertungsknöpfe → SM-2-Qualität
export const SRS_RATINGS = [
  ['Nochmal', C.shu, 1],
  ['Schwer', '#E8A020', 3],
  ['Gut', C.matcha, 4],
  ['Leicht', C.indigo, 5],
]

// Mischt ein Array (neue Kopie).
export function shuffled(arr) {
  return [...arr].sort(() => Math.random() - 0.5)
}

// Rand-/Hintergrundfarbe für eine Übungs-Antwortoption nach Zustand:
// 'correct' = richtig (Lösung, evtl. nach Aufdecken), 'wrong' = falsch gewählt,
// 'neutral' = noch nicht aufgedeckt / nicht betroffene Option. Bündelt das
// wiederkehrende Muster aus den Quiz-Komponenten (matcha=richtig, shu=falsch).
export function feedbackColor(state) {
  const color = state === 'correct' ? C.matcha : state === 'wrong' ? C.shu : C.washiDark
  return { border: color, bg: state === 'neutral' ? '#fff' : `${color}20` }
}

// Antwortmöglichkeiten pro Multiple-Choice-Runde. Mehr Optionen = weniger
// Treffer per Ausschlussprinzip (Raten durch Wegstreichen der offensichtlich
// Falschen).
export const OPTIONS_PER_ROUND = 6

// Lesung eines Kana; unbekannte Zeichen gelten als eigene „Lesung".
const soundOf = k => KANA_DATA[k]?.romaji ?? k

// Wählt bis zu n Ablenker zu `ch` aus `pool`. Kein Ablenker klingt wie `ch`
// oder wie ein anderer Ablenker: sonst stünden etwa は und ハ zugleich zur Wahl
// – beim Hören ununterscheidbar (aber nur eines galt als richtig), beim
// Erkennen zweimal dieselbe Lesung „ha".
export function pickDistractors(ch, pool, n) {
  const seen = new Set([soundOf(ch)])
  const out = []
  for (const k of shuffled(pool)) {
    if (out.length >= n) break
    const s = soundOf(k)
    if (seen.has(s)) continue
    seen.add(s); out.push(k)
  }
  return out
}

// Baut Multiple-Choice-Runden über die gelernten Kana. Die Zahl der Ablenker
// passt sich an, falls noch nicht genug Zeichen gelernt sind.
export function buildRounds(learnedKana, optionCount = OPTIONS_PER_ROUND) {
  const pool = [...new Set(learnedKana)]
  return shuffled(pool).map(ch => {
    const distractors = pickDistractors(ch, pool, optionCount - 1)
    const options = shuffled([ch, ...distractors])
    return { char: ch, options }
  })
}

// Vokabel-Kenntnisstufen nach SRS-Intervall (Tage). Grenzen aus SRS_STAGE_BOUNDS,
// damit Anzeige und Rückstufungs-Logik (sm2) nicht auseinanderlaufen.
export const SRS_STAGES = [
  { label: 'Neu', color: '#B3AA92', test: e => (e.interval || 0) < SRS_STAGE_BOUNDS[0] },
  { label: 'Lernphase', color: '#DA4A38', test: e => e.interval >= SRS_STAGE_BOUNDS[0] && e.interval < SRS_STAGE_BOUNDS[1] },
  { label: 'Vertraut', color: '#E8A020', test: e => e.interval >= SRS_STAGE_BOUNDS[1] && e.interval < SRS_STAGE_BOUNDS[2] },
  { label: 'Gefestigt', color: '#5E8A6A', test: e => e.interval >= SRS_STAGE_BOUNDS[2] && e.interval < SRS_STAGE_BOUNDS[3] },
  { label: 'Gemeistert', color: '#1E4368', test: e => e.interval >= SRS_STAGE_BOUNDS[3] },
]

// Kenntnisstufe (0 = Neu … 4 = Gemeistert) einer SRS-Karte – aus denselben Tests
// wie SRS_STAGES, damit Anzeige und Sterne-Berechnung nicht auseinanderlaufen.
export function srsStageIndex(entry) {
  if (!entry) return 0
  for (let i = SRS_STAGES.length - 1; i >= 0; i--) if (SRS_STAGES[i].test(entry)) return i
  return 0
}

// Stark überfällig: mindestens ein ganzes Intervall UND eine Woche über die Zeit. Gerechnet ab
// der letzten Bewertung (elapsedDays), nicht ab `due` – nach einer Rückkehr werden Fälligkeiten
// nach hinten verteilt, ohne dass die Karte wiederholt wurde.
export const OVERDUE_MIN_DAYS = 7
function lateness(entry, today) {
  const interval = entry?.interval || 0
  if (interval < 1) return 0
  const late = elapsedDays(entry, today) - interval
  return late >= OVERDUE_MIN_DAYS ? late / interval : 0
}
// Kenntnisstufe von HEUTE: die gespeicherte Stufe, bei stark überfälligen Karten eine niedriger,
// ab dem dreifachen Intervall zwei. Nur für Darstellung und Übungsform (verblasste Sterne,
// Satz tippen); der Wiederholungsplan selbst rechnet weiter mit dem gespeicherten Intervall.
export function currentStageIndex(entry, today = localDate()) {
  const r = lateness(entry, today)
  return Math.max(0, srsStageIndex(entry) - (r >= 3 ? 2 : r >= 1 ? 1 : 0))
}

// Japanische Schrift: Hiragana, Katakana (auch Halbbreite), Kanji, 〜 und 々.
const JP_SCRIPT = /[\u3005\u301c\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff66-\uff9f]/

// Darf die Karte Deutsch → Japanisch gefragt werden? Nur Wörter/Wendungen mit einer
// deutschen Bedeutung, die selbst keine japanische Schrift enthält (sonst stünde die
// Antwort schon auf der Vorderseite). info = srsItemInfo(...).
export function askableInGerman(info) {
  return !!info && !!info.isWord && !info.isGrammar && !!info.de && !JP_SCRIPT.test(info.de)
}

// Abfragerichtung einer Karteikarte (components/Flashcard.jsx):
//   'jp-de' – vorn die Schrift, aufgedeckt Lesung und Bedeutung (wie bisher)
//   'de-jp' – vorn die deutsche Bedeutung, aufgedeckt Schrift, Lesung und Ton
// Eine Darstellungsvariante im SELBEN SRS-Eintrag: kein neuer Schlüssel, kein neues Feld.
// Regeln:
//   • Kana, Grammatik und alles ohne deutsche Bedeutung: immer 'jp-de'.
//   • Steht in der Bedeutung selbst japanische Schrift (z. B. 半: „halb (〜時半 = halb
//     nach)“), verriete die Vorderseite die Antwort: immer 'jp-de' (askableInGerman).
//   • Wörter/Wendungen unter Stufe 2 (Neu, Lernphase): 'jp-de' – erst erkennen, dann abrufen.
//   • Ab Stufe 2 (Vertraut) abwechselnd, nach der Parität von entry.reps: stabil, solange
//     die Karte unbewertet ist (kein Richtungswechsel bei jedem Rendern), aber über die
//     Wiederholungen hinweg kommen beide Richtungen dran. `salt` (optional, ganzzahlig)
//     verschiebt die Parität, falls ein Aufrufer gezielt die andere Richtung zuerst will.
export function cardDirection(key, entry, { extraPhrases, salt = 0 } = {}) {
  const info = srsItemInfo(key, extraPhrases)
  if (!askableInGerman(info)) return 'jp-de'
  if (srsStageIndex(entry) < 2) return 'jp-de'
  const n = (Number(entry.reps) || 0) + (Number(salt) || 0)
  return Math.abs(n) % 2 === 1 ? 'de-jp' : 'jp-de'
}
