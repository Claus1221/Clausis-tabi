import { KANA_DATA, LESSONS, KANA_LESSON_BY_ID } from '../data/kana.js'
import { WORD_BLOCKS, WORD_BY_KANJI } from '../data/words.js'
import { CHAPTER_BY_ID, CHAPTER_WORD } from '../data/chapters.js'
import { PATH } from '../data/path.js'
import { localDate, localDateTime } from '../useProgress.js'
import { learnedItems, retiredKanaSet } from './learned.js'
import { isGrammarKey } from './grammarSrs.js'
import { isSentenceKey, sentenceOfKey, sentencesForStation, sentenceKey } from './sentences.js'
import { srsStageIndex } from './srs.js'
import { chapterSrsKeys } from './chapters.js'
import { furthestDoneIndex, nextOpenIndex } from './path.js'
import { comebackState, halved, worldsOf, experiencedWorlds, freshEtappeStatus } from './comeback.js'

// ─── Die eine Wiederholung: welche Karten heute drankommen ───────────────────
// Reine Funktionen (kein React). Alle Wiederholen-Einstiege der App (Reise,
// Üben, Fortschritt) starten dieselbe Sitzung aus buildReviewDeck – gedeckelt
// auf den Tagesumfang und nach Nutzen ausgewählt; abgefragt wird die Auswahl gemischt
// (presentationOrder), damit zusammen Gelerntes nicht in Reihenfolge kommt.

// Tagesumfang in Karten (Einstellung settings.dailySize).
export const DAILY_SIZES = { klein: 15, mittel: 30, gross: 45 }
export const DAILY_SIZE_DEFAULT = 'mittel'
// So viele Karten bringt „10 weitere“ nach dem Tagespensum.
export const MORE_CARDS = 10
// Höchstens so viele Kana-Stichproben je Sitzung: Zeichen lernt man ab einem
// gewissen Punkt über Wörter, nicht über Einzelkarten.
export const MAX_KANA = 3

// Gespeicherter Tagesumfang, sonst aus dem XP-Tagesziel abgeleitet (≤ 120 klein,
// ≤ 250 mittel, sonst groß). Ohne beides: mittel. Es wird nichts geschrieben –
// die Ableitung passiert bei jedem Lesen, bis jemand selbst wählt.
export function dailySizeOf(settings) {
  const s = settings || {}
  if (DAILY_SIZES[s.dailySize]) return s.dailySize
  const goal = Number(s.dailyGoal)
  if (!Number.isFinite(goal) || goal <= 0) return DAILY_SIZE_DEFAULT
  return goal <= 120 ? 'klein' : goal <= 250 ? 'mittel' : 'gross'
}
export const dailyLimit = settings => DAILY_SIZES[dailySizeOf(settings)]
// Tagesumfang heute: in der Wiedereinstiegswoche (lib/comeback.js) halbiert.
export function effectiveDailyLimit(progress, settings, { now = new Date() } = {}) {
  const limit = dailyLimit(settings)
  return comebackState(progress, localDate(now)).week ? halved(limit) : limit
}

// Priorität der Kartenarten (kleiner = früher).
export const CLASS_ORDER = ['sentence', 'stageWord', 'word', 'grammar', 'kana']
const RANK = Object.fromEntries(CLASS_ORDER.map((c, i) => [c, i]))

// Schlüssel der Wörter, die zu einer Station gehören (Wortblock oder Kapitel).
export function nodeWordKeys(node) {
  if (node.type === 'word') return (WORD_BLOCKS.find(b => b.id === node.id)?.words || []).map(w => w.kanji)
  if (node.type === 'chapter') { const c = CHAPTER_BY_ID[node.id]; return c ? chapterSrsKeys(c) : [] }
  return []
}

// Karten einer Station, die sich als Karteikarte (srsItemInfo: Schrift vorne, Lesung
// und Bedeutung hinten) üben lassen: Wörter (Wortblock, Kapitel) und die Zeichen einer
// Kana-Lektion. Bewusst NICHT in nodeWordKeys – dort würden Kana als Etappen-Wörter
// vorgezogen. Grammatik (g:<id>) fehlt absichtlich: ihre Karte ist eine Lückensatz-
// Aufgabe (GrammarDrill), keine Karteikarte. Szenen und Kapitel: ihre Satzkarten (s:<id>,
// lib/sentences.js) – die übt „Kurz üben“ im Satzmodus (components/SentenceCard.jsx über
// Flashcard). Kapitel: erst die Wörter, dann die Sätze.
const stationSentenceKeys = id => sentencesForStation(id).map(s => sentenceKey(s.id))
export function nodeCardKeys(node) {
  if (!node) return []
  if (node.type === 'kana') return [...(KANA_LESSON_BY_ID[node.id]?.kana || [])]   // hx1: keine Karten
  if (node.type === 'dialog') return stationSentenceKeys(node.id)
  if (node.type === 'chapter') return [...nodeWordKeys(node), ...stationSentenceKeys(node.id)]
  return nodeWordKeys(node)
}

// Index der Welt- bzw. Etappen-Überschrift, zu der Pfad-Position i gehört (-1 = keine).
function worldStart(path, i) {
  for (let j = Math.min(i, path.length - 1); j >= 0; j--) if (path[j].world) return j
  return -1
}

// Wörter der zuletzt erlebten und der nächsten Etappe: die Welt mit der am
// weitesten erledigten Station und die Welt der nächsten offenen Station. Diese
// Wörter braucht man gerade – sie kommen vor allen übrigen.
export function stageWordKeys(progress, path = PATH) {
  const starts = new Set()
  const frontier = furthestDoneIndex(path, progress)
  const next = nextOpenIndex(path, progress)
  if (frontier >= 0) starts.add(worldStart(path, frontier))
  if (next < path.length) starts.add(worldStart(path, next))
  const keys = new Set()
  for (const s of starts) {
    if (s < 0) continue
    for (let i = s + 1; i < path.length && !path[i].world; i++) nodeWordKeys(path[i]).forEach(k => keys.add(k))
  }
  return keys
}

// Kartenart eines Schlüssels. Ein Schlüssel, der zugleich Kana und Wort ist,
// zählt als Wort (dieselbe Karte, die wichtigere Rolle).
export function cardClass(key, { stageWords = new Set(), extra = {} } = {}) {
  if (typeof key === 'string' && key.startsWith('s:')) return 'sentence'
  if (isGrammarKey(key)) return 'grammar'
  if (stageWords.has(key)) return 'stageWord'
  const isWord = !!(WORD_BY_KANJI[key] || CHAPTER_WORD[key] || extra[key])
  if (!isWord && KANA_DATA[key]) return 'kana'
  return 'word'
}

// Fällig zu einem festen Zeitpunkt (wie useProgress: isDue, aber mit `now`).
export function isDueAt(entry, nowStr) {
  return !entry || !entry.due || entry.due <= nowStr
}

// Ganze Tage zwischen zwei Datums-Strings ('YYYY-MM-DD…', Uhrzeit wird ignoriert).
function dayNumber(s) {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86400000
}

// Überfälligkeit relativ zum Intervall: (heute − due) / interval. Eine Karte, die
// um ihr ganzes Intervall überzogen ist, droht eher vergessen zu werden als eine,
// die nur einen Tag über einem 60-Tage-Intervall liegt.
export function overdueRatio(entry, today) {
  if (!entry || !entry.due) return 0
  const late = dayNumber(today) - dayNumber(entry.due)
  return late / Math.max(1, entry.interval || 0)
}

// Heute schon bewertete Karten (Feld `lr` = Tag der letzten Bewertung, schreibt
// useProgress: reviewCard). Sie zählen gegen den Tagesumfang – je Karte einmal,
// auch wenn sie nach „Nochmal“ am selben Tag erneut drankommt (siehe isRetry).
export function reviewedToday(progress, keys, today = localDate()) {
  const srs = progress?.srs || {}
  return (keys || learnedItems(progress)).filter(k => srs[k]?.lr === today).length
}

// Alle fälligen Karten in Prioritäts-Reihenfolge (ungedeckelt; die
// Kana-Obergrenze greift erst in buildReviewDeck). Sortierung innerhalb einer Klasse:
// erst Lernphase/Vertraut (Stufe < 3), dann Gefestigt und höher, danach nach
// Überfälligkeit absteigend; bei Gleichstand stabil nach Lern-Reihenfolge.
// `stageWords` ersetzt bei Bedarf die Menge der vorgezogenen Wörter (Wiedereinstieg:
// die Wörter der letzten beiden Etappen).
// Stillgelegte Kana (lib/learned.js: isRetiredKana) fehlen hier – und damit in jedem
// Deck und jedem Fällig-Zähler, der auf dieser Rangliste aufbaut. Ihr srs-Eintrag bleibt
// unverändert; fällt die Stilllegung weg, sind sie sofort wieder dabei.
export function rankDueCards(progress, { now = new Date(), path = PATH, exclude = [], stageWords } = {}) {
  const p = progress || {}
  const srs = p.srs || {}
  const nowStr = localDateTime(now)
  const today = localDate(now)
  const skip = new Set(exclude)
  const ctx = { stageWords: stageWords || stageWordKeys(p, path), extra: p.extraPhrases || {} }
  const retired = retiredKanaSet(p)
  return learnedItems(p)
    .map((key, order) => ({ key, order, entry: srs[key] }))
    .filter(c => !skip.has(c.key) && isDueAt(c.entry, nowStr))
    .map(c => ({
      ...c,
      cls: cardClass(c.key, ctx),
      firm: srsStageIndex(c.entry) >= 3 ? 1 : 0,
      overdue: overdueRatio(c.entry, today),
      retry: c.entry?.lr === today,
    }))
    .filter(c => c.cls !== 'kana' || !retired.has(c.key))
    .sort((a, b) => RANK[a.cls] - RANK[b.cls] || a.firm - b.firm || b.overdue - a.overdue || a.order - b.order)
}

// Aus der Rangliste die ersten `limit` Karten. Kana stehen ohnehin am Ende; im
// ersten Durchgang kommen höchstens MAX_KANA davon dazu. Bleibt danach noch Platz
// (es sind nicht genug andere Karten fällig – typisch in der Kana-Phase), füllt
// ein zweiter Durchgang mit den übrigen Kana auf. Die Grenze schützt also nur
// davor, dass Kana andere Karten verdrängen; sie lässt fällige Kana nie liegen,
// wenn der Tagesumfang Platz hat – außer mit fillKana = false (Wiedereinstieg: dort
// gilt die Grenze hart, und `maxKana` zieht dort die heute schon bewerteten Kana ab).
function pickDeck(ranked, limit, { fillKana = true, maxKana = MAX_KANA } = {}) {
  const out = []
  const skipped = []
  let kana = 0
  for (const c of ranked) {
    if (out.length >= limit) break
    if (c.cls === 'kana') {
      if (kana >= maxKana) { skipped.push(c.key); continue }
      kana++
    }
    out.push(c.key)
  }
  for (const k of fillKana ? skipped : []) {
    if (out.length >= limit) break
    out.push(k)
  }
  return out
}

// Das Wiederholungsdeck: höchstens `limit` fällige Karten; mehr als MAX_KANA
// Kana nur, wenn sonst Platz frei bliebe (siehe pickDeck). `exclude` = Karten, die in dieser Sitzung schon dran waren.
export function buildReviewDeck(progress, { limit = DAILY_SIZES[DAILY_SIZE_DEFAULT], now = new Date(), path = PATH, exclude = [] } = {}) {
  return pickDeck(rankDueCards(progress, { now, path, exclude }), limit)
}

// Wiederholungsversuche: fällige Karten, die heute schon bewertet wurden – also
// mit „Nochmal“ und nach LAPSE_RETRY_HOURS wieder dran. Sie zählen bereits im
// Tagesumfang (lr = heute) und verbrauchen ihn nicht ein zweites Mal: Gerade die
// Wiederholung nach einem Fehler am selben Tag ist die wichtigste Karte.
export const isRetry = c => !!c.retry

// Das Tagesdeck aus einer Rangliste: alle Wiederholungsversuche plus der Rest des
// Tagesumfangs aus den übrigen Karten (dort mit Kana-Obergrenze, siehe pickDeck). Reihenfolge
// bleibt die der Rangliste.
function pickToday(ranked, rest) {
  const chosen = new Set([
    ...ranked.filter(isRetry).map(c => c.key),
    ...pickDeck(ranked.filter(c => !isRetry(c)), rest),
  ])
  return ranked.filter(c => chosen.has(c.key)).map(c => c.key)
}

// Wie viele neue Karten „Wiederholen“ jetzt noch startet: der Rest des Tagesumfangs
// (Wiederholungsversuche kommen in todayDeck zusätzlich dazu).
export function sessionLimit(progress, settings, { now = new Date() } = {}) {
  return Math.max(0, effectiveDailyLimit(progress, settings, { now }) - reviewedToday(progress, undefined, localDate(now)))
}

// Das Deck, mit dem „Wiederholen“ jetzt startet: Rest des Tagesumfangs plus alle
// heute schon einmal vergessenen, wieder fälligen Karten.
export function todayDeck(progress, settings, { now = new Date(), path = PATH } = {}) {
  return pickToday(rankDueCards(progress, { now, path }), sessionLimit(progress, settings, { now }))
}

// ─── Reihenfolge der Abfrage ─────────────────────────────────────────────────
// Die Rangliste entscheidet, WELCHE Karten heute drankommen – nicht, in welcher
// Reihenfolge sie abgefragt werden. Karten eines Lernblocks (z. B. die Zahlen いち, に,
// さん …) wurden zusammen gelernt, stehen im Plan gleichauf und kämen sonst in
// Lern-Reihenfolge hintereinander: Dann liest man die Antwort aus der Folge ab, statt
// sie zu erinnern. Deshalb wird die Auswahl gemischt und so gelegt, dass möglichst nie
// zwei Karten desselben Blocks direkt aufeinander folgen.

let blockOfKey = null
function buildBlockIndex() {
  const m = new Map()
  for (const l of LESSONS) for (const k of l.kana) if (!m.has(k)) m.set(k, `kana:${l.id}`)
  for (const b of WORD_BLOCKS) for (const w of b.words) m.set(w.kanji, `word:${b.id}`)
  for (const c of Object.values(CHAPTER_BY_ID)) for (const k of chapterSrsKeys(c)) if (!WORD_BY_KANJI[k]) m.set(k, `chapter:${c.id}`)
  return m
}
// Lernblock einer Karte: Wortblock, Kapitel, Kana-Lektion, „Grammatik“ oder – bei
// Satzkarten – die Station, die sie freischaltet. Unbekannte Schlüssel (z. B. Wendungen
// aus Gesprächen) bilden je eine eigene Gruppe.
export function cardBlock(key) {
  if (isGrammarKey(key)) return 'grammar'
  if (isSentenceKey(key)) { const s = sentenceOfKey(key); return s?.station ? `station:${s.station}` : `key:${key}` }
  if (!blockOfKey) blockOfKey = buildBlockIndex()
  return blockOfKey.get(key) || `key:${key}`
}

// Mischt `keys` (Fisher-Yates mit `rng`) und legt sie dann der Reihe nach: Als Nächstes
// kommt die erste noch freie Karte aus einem anderen Block als die vorige – aber nur,
// wenn sich der Rest danach noch ohne zwei gleiche Blocks hintereinander legen lässt
// (sonst liefe es am Ende auf „一, 三“ direkt nacheinander hinaus). Geht es gar nicht
// anders (z. B. nur ein Block), bleibt es bei der Mischung. Die Menge der Karten
// ändert sich nie.
export function presentationOrder(keys, { rng = Math.random, blockOf = cardBlock } = {}) {
  const rest = [...keys]
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[rest[i], rest[j]] = [rest[j], rest[i]]
  }
  const count = new Map()
  for (const k of rest) count.set(blockOf(k), (count.get(blockOf(k)) || 0) + 1)
  // Lässt sich der Rest (r Karten) so legen, dass er nicht mit Block `prev` beginnt und
  // nie zwei gleiche Blocks aufeinander folgen?
  const feasible = (r, prev) => {
    for (const [b, c] of count) if (c > (b === prev ? Math.floor(r / 2) : Math.floor((r + 1) / 2))) return false
    return true
  }
  const out = []
  let last = null
  while (rest.length) {
    let pick = -1
    for (let i = 0; i < rest.length; i++) {
      const b = blockOf(rest[i])
      if (b === last) continue
      count.set(b, count.get(b) - 1)
      const ok = feasible(rest.length - 1, b)
      count.set(b, count.get(b) + 1)
      if (ok) { pick = i; break }
    }
    if (pick < 0) pick = rest.findIndex(k => blockOf(k) !== last)
    if (pick < 0) pick = 0
    const [k] = rest.splice(pick, 1)
    last = blockOf(k)
    count.set(last, count.get(last) - 1)
    out.push(k)
  }
  return out
}

// Kennzahlen für Knöpfe und Banner – eine Quelle, damit überall dieselbe Zahl steht.
//   due       alle fälligen Karten
//   limit     Tagesumfang (in der Wiedereinstiegswoche halbiert)
//   doneToday heute schon bewertet
//   today     so viele Karten startet „Wiederholen“ jetzt (= todayDeck)
export function reviewSummary(progress, settings, { now = new Date() } = {}) {
  const limit = effectiveDailyLimit(progress, settings, { now })
  const doneToday = reviewedToday(progress, undefined, localDate(now))
  const ranked = rankDueCards(progress, { now })
  const today = pickToday(ranked, Math.max(0, limit - doneToday)).length
  return { due: ranked.length, limit, doneToday, today }
}

// „1 Karte“ / „5 Karten“.
const cardWord = n => (n === 1 ? 'Karte' : 'Karten')
export const cardCount = n => `${n} ${cardWord(n)}`
// „1 weitere Karte“ / „10 weitere Karten“ (Knopf zum Nachlegen).
export const moreCount = n => `${n} weitere ${cardWord(n)}`

// ─── Wiedereinstieg (lib/comeback.js) ────────────────────────────────────────

// Kartenschlüssel (Wörter) der Stationen einer Welt.
export function worldWordKeys(world) {
  const keys = new Set()
  for (const n of world.nodes) nodeWordKeys(n).forEach(k => keys.add(k))
  return keys
}

// Wörter der zuletzt erlebten `n` Welten (lib/comeback.js: experiencedWorlds), plus aller
// Welten, die der Kurz-Test DIESER Rückkehr zum Auffrischen markiert hat (etappeStatus,
// siehe freshEtappeStatus – ältere Markierungen ziehen nicht dauerhaft Karten ins Deck).
export function recentWorldWordKeys(progress, { path = PATH, n = 2, today = localDate() } = {}) {
  const status = freshEtappeStatus(progress, today)
  const worlds = worldsOf(path)
  // Map nach Schlüssel: beide Quellen bringen eigene Welt-Objekte mit.
  const chosen = new Map([...experiencedWorlds(progress, { path }).slice(-n), ...worlds.filter(w => status[w.key] === 'auffrischen')].map(w => [w.key, w]))
  const keys = new Set()
  for (const w of chosen.values()) worldWordKeys(w).forEach(k => keys.add(k))
  return keys
}

// Anteil der Satz- und Etappen-Wortkarten am Deck ab der Stufe „Pause“.
export const RECENT_SHARE = 0.7

// Das Deck des Willkommens-Ablaufs. Kurze Pause: die normale Priorität. Ab der Stufe
// „Pause“: Satzkarten und Wörter der letzten beiden Etappen zuerst (so ist das Deck zu
// ≥ 70 % aus diesen, solange genug davon fällig sind), höchstens `maxKana` Kana (hart).
export function comebackDeck(progress, { limit = 20, stage = 'pause', now = new Date(), path = PATH, maxKana = MAX_KANA } = {}) {
  if (limit <= 0) return []
  if (stage === 'kurz') return buildReviewDeck(progress, { limit, now, path })
  const today = localDate(now)
  // Die heutigen Welten sind kleiner als die Etappen aus Schritt 10: reichen die fälligen
  // Wörter der letzten beiden nicht für 70 % des Decks, kommen weiter zurückliegende dazu.
  const due = new Set(rankDueCards(progress, { now, path }).map(c => c.key))
  const need = Math.ceil(limit * RECENT_SHARE)
  const touched = experiencedWorlds(progress, { path }).length
  let words = recentWorldWordKeys(progress, { path, today })
  for (let n = 3; n <= touched && [...words].filter(k => due.has(k)).length < need; n++) {
    words = recentWorldWordKeys(progress, { path, n, today })
  }
  const ranked = rankDueCards(progress, { now, path, stageWords: words })
  return pickDeck(ranked, limit, { fillKana: false, maxKana: Math.max(0, maxKana) })
}

// Heute schon bewertete Kana-Karten (zählen gegen die Kana-Grenze des Ablaufs).
export function kanaReviewedToday(progress, today = localDate()) {
  const srs = progress?.srs || {}
  const ctx = { extra: progress?.extraPhrases || {} }
  return learnedItems(progress).filter(k => srs[k]?.lr === today && cardClass(k, ctx) === 'kana').length
}

// Die noch offenen Karten des Willkommens-Ablaufs heute – EINE Quelle für die Reise
// (Schritt erledigt? Zahl im Knopf) und die Karten-Sitzung im Üben-Tab. Sowohl die
// Kartenzahl (cb.cards) als auch die Kana-Grenze gelten für den ganzen Ablauf, nicht je
// Sitzung: Wer nur wenige Nicht-Kana-Karten fällig hat, bekäme sonst Runde um Runde
// wieder drei Kana, bis cb.cards voll sind. `cb` = comebackState(progress, heute).
export function comebackOpenDeck(progress, cb, { now = new Date(), path = PATH } = {}) {
  if (!cb || !cb.cards) return []
  const today = localDate(now)
  const limit = Math.max(0, cb.cards - reviewedToday(progress, undefined, today))
  const maxKana = MAX_KANA - kanaReviewedToday(progress, today)
  return comebackDeck(progress, { stage: cb.stage, limit, now, path, maxKana })
}

// Rückstand: alle fälligen Karten in Prioritäts-Reihenfolge, ohne die heute schon
// bewerteten (Wiederholungsversuche nach „Nochmal“ bleiben heute dran). Diese Karten
// verteilt useProgress: finishComeback über die nächsten Tage.
export function backlogKeys(progress, { now = new Date(), path = PATH } = {}) {
  return rankDueCards(progress, { now, path }).filter(c => !isRetry(c)).map(c => c.key)
}

// Überfällige Karten der Welten, die im Kurz-Test sicher saßen (> 80 %): sie werden
// ohne Einzelabfrage gestaffelt (useProgress: saveQuickTest).
export function strongWorldDueKeys(progress, worldKeys, { now = new Date(), path = PATH } = {}) {
  const want = new Set(worldKeys)
  const words = new Set()
  for (const w of worldsOf(path)) if (want.has(w.key)) worldWordKeys(w).forEach(k => words.add(k))
  return rankDueCards(progress, { now, path }).filter(c => words.has(c.key) && !isRetry(c)).map(c => c.key)
}
