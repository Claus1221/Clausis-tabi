import { SENTENCES, SENTENCE_BY_ID } from '../data/sentences.js'
import { CHAPTER_BY_ID } from '../data/chapters.js'
import { PATH } from '../data/path.js'
import { isNodeDone } from './path.js'
import { tokenize, distractorCandidates } from './buildTiles.js'
import { sameMeaning, lineFuri } from './dialog.js'
import { furiText } from './furi.js'
import { normalizeJa, similarity } from './listen.js'

// ─── Satzkarten (s:<id>) ─────────────────────────────────────────────────────
// Reine Funktionen (kein React). Daten: data/sentences.js. Eine Satzkarte ist ein
// normaler SRS-Eintrag unter `s:<id>`; abgefragt wird sie reihum in drei Formaten
// (sentenceFormat), dargestellt von components/SentenceCard.jsx.

export const SENTENCE_PREFIX = 's:'
export const sentenceKey = id => SENTENCE_PREFIX + id
export const isSentenceKey = key => typeof key === 'string' && key.startsWith(SENTENCE_PREFIX)
export const sentenceById = id => SENTENCE_BY_ID[id] || null
// Satz zu einem Schlüssel (null bei fremden/unbekannten Schlüsseln).
export const sentenceOfKey = key => (isSentenceKey(key) ? sentenceById(key.slice(SENTENCE_PREFIX.length)) : null)

// Was die Sprachausgabe bekommt: der vertonte Text (say, sonst jp – siehe data/sentences.js).
export const sentenceSay = s => (s ? s.say || s.jp : '')

// Derselbe Satz mit Kanji und Lesung (Schreibweise: lib/furi.js) für die Anzeige: eigenes
// furi → bei Szenen-Antworten das Lexikon (wie in der Szene selbst) → null. Kapitel-Sätze
// stehen schon mit Kanji da und zeigen ihre Lesung als eigene Zeile (kana).
export function sentenceFuri(s) {
  if (s?.furi) return s.furi
  if (s?.source?.type !== 'dialog') return null
  const f = lineFuri(s.jp)
  return f === s.jp ? null : f
}

// Bau-Kacheln eines Satzes: eigene tiles → die Kacheln des Kapitel-Satzbau-Schritts,
// aus dem er stammt → automatische Zerlegung (lib/buildTiles.js).
export function sentenceTiles(s) {
  if (!s) return []
  if (s.tiles?.length) return [...s.tiles]
  if (s.source?.type === 'chapter') {
    const step = CHAPTER_BY_ID[s.source.id]?.steps?.[s.source.step]
    if (step?.kind === 'build' && step.answer?.length) return [...step.answer]
  }
  return tokenize(s.jp)
}

// Anzeige-Infos (für lib/srs.js: srsItemInfo, Flashcard, Mein Japanisch).
export function sentenceInfo(key) {
  const s = sentenceOfKey(key)
  if (!s) return null
  return { id: s.id, jp: s.jp, kana: s.kana, de: s.de, say: sentenceSay(s), furi: sentenceFuri(s), station: s.station, tiles: sentenceTiles(s) }
}

// Sätze, die eine Station freischaltet.
export function sentencesForStation(stationId) {
  return SENTENCES.filter(s => s.station && s.station === stationId)
}

// ─── Keine Dopplung mit übernommenen Wendungen ───────────────────────────────
// Wendungen aus freien Gesprächen (useProgress: addPhrase) sind eigene SRS-Karten mit
// dem japanischen TEXT als Schlüssel (progress.extraPhrases + progress.srs[text]).
// Ist derselbe Satz schon so eine Karte, wird die Satzkarte weder eingeplant noch
// abgefragt – sonst käme er zweimal. Verglichen wird ohne Leerraum und Satzzeichen.
export const normJp = t => String(t || '').replace(/[\s　。、，,.！？!?「」]/g, '')
function extraPhraseTexts(progress) {
  const extra = progress?.extraPhrases || {}
  const srs = progress?.srs || {}
  return new Set(Object.keys(extra).filter(k => srs[k]).map(normJp))
}
export function duplicatesExtraPhrase(s, progress, texts = extraPhraseTexts(progress)) {
  if (!s || !texts.size) return false
  return [s.jp, s.kana, s.say].some(t => t && texts.has(normJp(t)))
}

// Pfad-Position einer Station (für die Reihenfolge beim Einplanen).
let pathIndex = null
function stationIndex(id) {
  if (!pathIndex) pathIndex = new Map(PATH.map((n, i) => [n.id, i]).filter(([id]) => id))
  return pathIndex.has(id) ? pathIndex.get(id) : Infinity
}
const stationNode = id => PATH.find(n => n.type && n.id === id) || null

// Schlüssel aller Satzkarten, deren Station erledigt ist (Abhak-Logik aus lib/path.js:
// Szenen über completedDialogs, Kapitel über completedChapters …) – ohne Sätze, die
// schon als übernommene Wendung im Plan stehen. Reihenfolge: nach Pfad-Position der
// Station, damit das gestaffelte Einplanen (8 pro Tag) mit dem Frühesten beginnt.
export function unlockedSentenceKeys(progress) {
  const texts = extraPhraseTexts(progress)
  return SENTENCES
    .map((s, order) => ({ s, order }))
    .filter(({ s }) => {
      const node = s.station && stationNode(s.station)
      return node && isNodeDone(node, progress) && !duplicatesExtraPhrase(s, progress, texts)
    })
    .sort((a, b) => stationIndex(a.s.station) - stationIndex(b.s.station) || a.order - b.order)
    .map(({ s }) => sentenceKey(s.id))
}

// Freigeschaltete, aber noch nicht eingeplante Satzkarten (kein Eintrag oder nur eine
// Notiz ohne Fälligkeit) – genau die, die TabiApp.jsx über scheduleNew einplant. Leer,
// sobald alles eingeplant ist: dann schreibt der Effekt nichts (keine Schreib-Schleife).
export function sentencesToSchedule(progress) {
  const srs = progress?.srs || {}
  return unlockedSentenceKeys(progress).filter(k => !srs[k] || srs[k].due == null)
}

// Satzkarten im Umlauf (lib/learned.js: learnedItems): nur EINGEPLANTE (Eintrag mit
// Fälligkeit) – eine Karte ohne Eintrag gälte sonst sofort als fällig, und wer schon
// viele Stationen erledigt hat, bekäme einen Fällig-Berg. Eingeplant werden sie über
// scheduleNew (TabiApp.jsx, gestaffelt). Unbekannte IDs und Dopplungen mit
// übernommenen Wendungen bleiben draußen.
export function sentenceKeysInPlay(progress) {
  const srs = progress?.srs || {}
  const texts = extraPhraseTexts(progress)
  return Object.keys(srs).filter(k => {
    if (!isSentenceKey(k) || srs[k]?.due == null) return false
    const s = sentenceOfKey(k)
    return !!s && !duplicatesExtraPhrase(s, progress, texts)
  })
}

// ─── Abfrage-Format ──────────────────────────────────────────────────────────
// Reihum nach der Zahl der Wiederholungen (srs-Eintrag `reps`):
// Sätze des Gegenübers (hearOnly, z. B. 温めますか？) werden immer nur gehört.
//   0 → 'listen'  Satz hören → deutsche Bedeutung wählen
//   1 → 'build'   deutscher Satz → aus Kacheln (+ Ablenkern) bauen
//   2 → 'speak'   deutscher Satz → sprechen (Spracherkennung)
// Ohne Spracherkennung (lib/listen.js: SPEECH_INPUT_SUPPORTED) wird 'speak' zu 'build'.
// Nach „Nochmal“ wieder das leichteste Format ('listen'): sm2 (useProgress.js) setzt
// reps bei einem Fehler nur auf max(2, reps−1) – reps allein schickte die Karte sonst
// gerade nach einem Fehler ins schwerste Format (und hielte sie dort fest). Erkennbar ist
// der Rückfall an `lapsed: true` (bleibt auch, wenn die Fälligkeit nach einer Pause verteilt
// wird) oder an der untertägigen Fälligkeit ('YYYY-MM-DDTHH:mm'), die nur sm2 nach
// „Nochmal“ schreibt.
// Mit `sentence`: Ist Bauen für diesen Satz wertlos (≤ 3 Kacheln und kein Ablenker –
// die Reihenfolge ergibt sich von selbst), kommt stattdessen Sprechen bzw. Hören.
export const SENTENCE_FORMATS = ['listen', 'build', 'speak']
export const lapsedCard = card => card?.lapsed === true || (typeof card?.due === 'string' && card.due.includes('T'))
export function trivialBuild(s) {
  if (!s) return false
  const tiles = sentenceTiles(s)
  return tiles.length <= 3 && distractorCandidates(tiles).length === 0
}
export function sentenceFormat(card, { speechSupported = false, sentence = null } = {}) {
  if (sentence?.hearOnly || lapsedCard(card)) return 'listen'
  const reps = Math.max(0, Math.floor(Number(card?.reps) || 0))
  let f = SENTENCE_FORMATS[reps % SENTENCE_FORMATS.length]
  if (f === 'speak' && !speechSupported) f = 'build'
  if (f === 'build' && sentence && trivialBuild(sentence)) f = speechSupported ? 'speak' : 'listen'
  return f
}

// ─── Hören: vier deutsche Bedeutungen ────────────────────────────────────────
// Richtig ist s.de; Ablenker sind Bedeutungen ANDERER Sätze – ohne Doppelte und ohne
// Fast-Synonyme (lib/dialog.js: sameMeaning, wie die Hörfrage der Szenen), sonst
// stünden zwei richtige Antworten zur Wahl. Sätze derselben `group` zuerst: Nach „Das macht
// 680 Yen“ fragt man mit anderen Preisen, sonst genügte es, „Yen“ zu hören. → gemischte Liste mit bis zu `n` Einträgen.
function shuffleWith(list, rng) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
export function listenChoices(s, { rng = Math.random, n = 4, pool = SENTENCES } = {}) {
  if (!s) return []
  const chosen = [s.de]
  const mixed = shuffleWith(pool, rng)
  const ordered = s.group ? [...mixed.filter(o => o.group === s.group), ...mixed.filter(o => o.group !== s.group)] : mixed
  for (const o of ordered) {
    if (chosen.length >= n) break
    if (!o?.de || o.id === s.id || normJp(o.jp) === normJp(s.jp)) continue
    if (chosen.some(de => sameMeaning(de, o.de))) continue
    chosen.push(o.de)
  }
  return shuffleWith(chosen, rng)
}

// ─── Sprechen: passt das Gesagte zum Satz? ───────────────────────────────────
// Ähnlichkeit wie in den Szenen (lib/listen.js: normalizeJa + Bigramm-Ähnlichkeit),
// verglichen mit Schrift- und Kana-Form. Richtig, wenn der Satz klar ähnlich ist
// (≥ SPOKEN_MIN) und kein anderer Kernsatz anderer Bedeutung besser passt – sonst ginge etwa
// „コーヒーを ください“ für „メニューを ください“ durch.
export const SPOKEN_MIN = 0.6
// furi ohne Lesungen = die Schreibung mit Kanji, wie sie die Spracherkennung liefert.
const formsOf = s => [s.jp, s.kana, s.say, s.furi && furiText(s.furi)].filter(Boolean)
function bestScore(s, heard) {
  let best = 0
  for (const f of formsOf(s)) {
    const nf = normalizeJa(f)
    for (const h of heard) best = Math.max(best, similarity(h, nf))
  }
  return best
}
export function spokenMatches(s, transcripts, { pool = SENTENCES } = {}) {
  // must: Ohne dieses Wort ist der Satz falsch, so ähnlich er sonst klingt (die Zahl).
  const heard = (transcripts || []).filter(Boolean).map(normalizeJa)
    .filter(h => h && (!s?.must || (h.includes(s.must) && !h.includes('じゅう' + s.must))))
  if (!s || !heard.length) return false
  const own = bestScore(s, heard)
  if (own < SPOKEN_MIN) return false
  for (const o of pool) {
    // Gleichbedeutende Sätze sind kein Gegenbeweis: Für „Was kostet das?“ ist auch
    // これは いくらですか richtig, obwohl es als eigener Kernsatz besser passt.
    if (o.id === s.id || sameMeaning(o.de, s.de)) continue
    if (bestScore(o, heard) > own) return false
  }
  return true
}
