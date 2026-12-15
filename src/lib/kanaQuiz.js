import { KANA_LESSONS, KANA_LESSON_BY_ID } from '../data/kana.js'
import { PATH } from '../data/path.js'

// ─── Kana über Wörter: Lesbarkeit und Lektionsquiz ───────────────────────────
// Reine Funktionen (kein React). Das Lektionsquiz (screens/players.jsx: LessonPlayer)
// fragt nicht mehr Zeichen → Romaji ab, sondern die Wörter der Lektion (data/kana.js:
// Feld words) in zwei Formaten: Wort hören → Wort (Kana) wählen, und Wort lesen →
// Bedeutung (Bild + Deutsch) wählen.

// Zeichen, die mit hx1 („Kleine Zeichen & Striche“) bekannt werden: kleine Kana, der
// Langvokal-Strich und die Kombinationszeichen für ゛/゜ (nach NFD-Zerlegung: が → か + ゛).
const HX_CHARS = new Set([...'ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶー', '゙', '゚'])
export const HX_LESSON = 'hx1'

const isKatakana = ch => ch >= '゠' && ch <= 'ヿ'

// Kleine Katakana → ihr großes Grundzeichen. hx1 zeigt die kleinen Zeichen nur in
// Hiragana (ゃ ゅ ょ っ); ein kleines ュ erkennt man erst, wenn man ユ kennt.
const SMALL_KATA_BASE = { ァ: 'ア', ィ: 'イ', ゥ: 'ウ', ェ: 'エ', ォ: 'オ', ッ: 'ツ', ャ: 'ヤ', ュ: 'ユ', ョ: 'ヨ', ヮ: 'ワ' }

// Grundzeichen eines Wortes (ohne ゛/゜, kleine Zeichen und ー) und ob es hx1-Zeichen
// braucht. 'がっこう' → { base: ['か','こ','う'], needsHx: true }. Kleine Katakana
// verlangen zusätzlich ihr Grundzeichen: 'メニュー' → base ['メ','ニ','ユ'].
export function wordChars(word) {
  const base = []
  let needsHx = false
  for (const ch of String(word).normalize('NFD')) {
    if (HX_CHARS.has(ch)) {
      needsHx = true
      if (SMALL_KATA_BASE[ch] && !base.includes(SMALL_KATA_BASE[ch])) base.push(SMALL_KATA_BASE[ch])
    } else base.push(ch)
  }
  return { base, needsHx }
}

// Kana-Lektionen in Pfad-Reihenfolge (IDs).
export function kanaLessonOrder(path = PATH) {
  return path.filter(n => n.type === 'kana' && KANA_LESSON_BY_ID[n.id]).map(n => n.id)
}

// Was bis einschließlich `lessonId` bekannt ist: die Grundzeichen der Schrift `script`
// (Lektionen derselben Schrift bis hierher) und ob hx1 schon dran war.
export function knownAt(lessonId, { path = PATH, script } = {}) {
  const order = kanaLessonOrder(path)
  const upto = order.indexOf(lessonId)
  const ids = upto < 0 ? [] : order.slice(0, upto + 1)
  const scr = script || KANA_LESSON_BY_ID[lessonId]?.script
  const chars = new Set()
  for (const id of ids) {
    const l = KANA_LESSON_BY_ID[id]
    if (l.script === scr) l.kana.forEach(k => chars.add(k))
  }
  return { chars, hx: ids.includes(HX_LESSON) }
}

// Lässt sich `word` an der Stelle von `lessonId` lesen? Alle Grundzeichen müssen in
// derselben Schrift gelernt sein (ein Katakana-Wort in einer Hiragana-Lektion ist nie
// lesbar), ゛/゜/kleine Zeichen/ー erst ab hx1.
export function readableAt(word, lessonId, { path = PATH } = {}) {
  const { base, needsHx } = wordChars(word)
  if (!base.length) return false
  const script = isKatakana(base[0]) ? 'Katakana' : 'Hiragana'
  const lessonScript = KANA_LESSON_BY_ID[lessonId]?.script
  if (script !== lessonScript) return false
  const known = knownAt(lessonId, { path, script })
  if (needsHx && !known.hx) return false
  return base.every(ch => known.chars.has(ch))
}

// Wörter dieser und der früheren Lektionen derselben Schrift (Pfad-Reihenfolge) –
// der Vorrat für Ablenker. Eigene Lektion zuerst, ohne Doppelte (nach Kana).
export function wordPool(lessonId, { path = PATH } = {}) {
  const order = kanaLessonOrder(path)
  const upto = order.indexOf(lessonId)
  const lesson = KANA_LESSON_BY_ID[lessonId]
  if (!lesson) return []
  const earlier = upto < 0 ? [] : order.slice(0, upto).map(id => KANA_LESSON_BY_ID[id]).filter(l => l.script === lesson.script)
  const seen = new Set()
  const out = []
  for (const w of [...(lesson.words || []), ...earlier.reverse().flatMap(l => l.words || [])]) {
    if (seen.has(w.kana)) continue
    seen.add(w.kana); out.push(w)
  }
  return out
}

export function shuffle(arr, rng) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// So viele Antwortmöglichkeiten je Frage (mindestens 3, wenn der Vorrat reicht).
export const WORD_QUIZ_OPTIONS = 4

// Ablenker für eine Wort-Frage aus `ordered` (Reihenfolge = Vorrang): verglichen wird das
// Antwort-Feld ('kana' oder 'de'); bei Bedeutungen ('de') auch keine zwei gleichen Bilder und
// keine sinnverwandten Wörter (near). Geteilt von Lektionsquiz und Etappen-Check
// (lib/stageCheck.js).
const isNear = (a, b) => (a.near || []).includes(b.kana) || (b.near || []).includes(a.kana)
export function wordDistractors(word, ordered, field, n = WORD_QUIZ_OPTIONS - 1) {
  const seen = new Set([word[field]])
  const pics = new Set([word.emoji])
  const out = []
  for (const w of ordered) {
    if (out.length >= n) break
    if (w.kana === word.kana || seen.has(w[field])) continue
    if (field === 'de' && ((w.emoji && pics.has(w.emoji)) || isNear(word, w) || out.some(d => isNear(d, w)))) continue
    seen.add(w[field]); pics.add(w.emoji); out.push(w)
  }
  return out
}

// Das Lektionsquiz: jedes Wort der Lektion einmal (gemischt), abwechselnd
//   'hear' – Wort hören (🔊 word.kana) → das richtige Wort (Kana) wählen
//   'read' – Wort lesen (Kana)        → die Bedeutung (Bild + Deutsch) wählen
// Ablenker aus anderen Wörtern derselben/früheren Lektionen derselben Schrift
// (wordPool), keine Doppelten: beim Hören keine zwei gleichen Kana, beim Lesen keine
// zwei gleichen Bedeutungen und keine zwei gleichen Bilder (☕ ココア/コーヒー) und keine
// sinnverwandten Wörter (Feld `near` am Wort, z. B. アイスクリーム ↔ アイス) – sonst wäre
// eine „falsche“ Antwort auch richtig. Eigene Lektion bevorzugt, dann die früheren.
// → [{ kind, word, options: [Wort …] }] (options enthält word genau einmal).
export function lessonWordQuiz(lesson, rng = Math.random, { path = PATH } = {}) {
  const words = lesson?.words || []
  if (!words.length) return []
  const pool = wordPool(lesson.id, { path })
  const own = new Set(words.map(w => w.kana))
  const startHear = rng() < 0.5
  return shuffle(words, rng).map((word, i) => {
    const kind = (i % 2 === 0) === startHear ? 'hear' : 'read'
    const field = kind === 'hear' ? 'kana' : 'de'
    const others = pool.filter(w => w.kana !== word.kana)
    const ordered = [
      ...shuffle(others.filter(w => own.has(w.kana)), rng),
      ...shuffle(others.filter(w => !own.has(w.kana)), rng),
    ]
    return { kind, word, options: shuffle([word, ...wordDistractors(word, ordered, field)], rng) }
  })
}

// Alle Kana-Lektionen mit Wortliste (für Datentests und das Audio-Skript).
export function allLessonWords() {
  return KANA_LESSONS.flatMap(l => l.words || [])
}
