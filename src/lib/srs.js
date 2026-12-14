import { C } from '../theme.js'
import { KANA_DATA } from '../data/kana.js'
import { WORD_BY_KANJI } from '../data/words.js'
import { CHAPTER_WORD } from '../data/chapters.js'
import { SRS_STAGE_BOUNDS } from '../useProgress.js'
import { isGrammarKey, topicForKey } from './grammarSrs.js'

// Anzeige-Infos für eine SRS-Karte (Kana, Wort-Kanji, eine aus einem freien
// Gespräch übernommene Wendung oder ein Grammatik-Thema). `extra` ist
// progress.extraPhrases – ohne das Argument verhält sich die Funktion wie bisher.
export function srsItemInfo(key, extra) {
  // Grammatik-Karten sehen anders aus als Vokabelkarten: vorne steht kein Wort,
  // sondern eine Aufgabe (siehe components/grammarDrill.jsx).
  if (isGrammarKey(key)) {
    const topic = topicForKey(key)
    return { reading: topic?.glyph, sub: topic?.title, isWord: false, isGrammar: true, topic }
  }
  const w = WORD_BY_KANJI[key]
  if (w) return { reading: w.kana, sub: `${w.romaji} · ${w.de}`, isWord: true }
  const cw = CHAPTER_WORD[key]   // Kapitel-Vokabel (nicht im Wort-Lexikon)
  if (cw) return { reading: cw.reading, sub: cw.de, isWord: true }
  const ph = extra?.[key]        // Wendung aus einem Gespräch
  if (ph) return { reading: ph.kana || key, sub: ph.de, isWord: true, fromTalk: true }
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
