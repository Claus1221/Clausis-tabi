import { DIALOG_FURI } from '../data/dialogs.js'
import { furiText, furiReading } from './furi.js'

// ─── Spracheingabe (Web Speech API, ja-JP) ───────────────────────────────────
// Gegenstück zu speech.js (Ausgabe): der Nutzer SPRICHT seine Antwort in den
// Gesprächs-Szenen, statt sie anzutippen. Zielgerät ist Android/Chrome
// (webkitSpeechRecognition, braucht Internet); wo die API fehlt (z. B. Firefox),
// bleibt Antippen der einzige Weg – die UI blendet das Mikro dann aus.
const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
export const SPEECH_INPUT_SUPPORTED = !!SR

let active = null
// Einmal zuhören (bis Sprechpause), Zwischenstände live melden. onFinal bekommt
// ALLE Erkennungs-Alternativen – der Abgleich prüft jede davon.
export function startListening({ onInterim, onFinal, onError, onEnd }) {
  if (!SR) { onError?.('unsupported'); return }
  stopListening()
  const rec = new SR()
  rec.lang = 'ja-JP'
  rec.interimResults = true
  rec.maxAlternatives = 5
  rec.continuous = false
  rec.onresult = (e) => {
    const res = e.results[e.results.length - 1]
    const alts = Array.from(res, a => a.transcript)
    if (res.isFinal) onFinal?.(alts)
    else onInterim?.(alts[0] || '')
  }
  rec.onerror = (e) => { if (e.error !== 'aborted') onError?.(e.error) }
  rec.onend = () => { if (active === rec) active = null; onEnd?.() }
  active = rec
  rec.start()
}

export function stopListening() {
  if (!active) return
  try { active.abort() } catch { /* schon beendet */ }
  active = null
}

// ─── Abgleich: Gesagtes ↔ Antwortoptionen ────────────────────────────────────
// Die Erkennung liefert Standard-Orthografie mit Kanji („ホテルまでお願いします"),
// die Dialoge stehen in Lern-Kana („ホテルまで おねがいします。"). Darum vor dem
// Vergleich: bekannte Kanji-Schreibweisen des Dialog-Wortschatzes → Kana
// (längste zuerst, damit 片道 vor 道 gewinnt), Satzzeichen/Leerraum weg,
// Katakana → Hiragana. Der Rest läuft über Bigramm-Ähnlichkeit, damit auch
// leicht abweichende Erkennungen (fehlende Partikel, andere Schreibung
// unbekannter Wörter) noch zugeordnet werden.
const KANJI_KANA = {
  'お願いします': 'おねがいします', 'お願い': 'おねがい',
  'お会計': 'おかいけい', '会計': 'かいけい',
  '分かりました': 'わかりました', '分かりません': 'わかりません', '分かり': 'わかり',
  'お休みなさい': 'おやすみなさい', 'お休み': 'おやすみ',
  '美味しい': 'おいしい', '大丈夫': 'だいじょうぶ',
  '食べません': 'たべません', '食べます': 'たべます',
  '助かります': 'たすかります', '助けて': 'たすけて',
  '行きましょう': 'いきましょう', '迷いました': 'まよいました',
  '着きました': 'つきました', '下さい': 'ください',
  '高い': 'たかい', '安い': 'やすい', '結構': 'けっこう', '以上': 'いじょう',
  '東京': 'とうきょう', '片道': 'かたみち', '往復': 'おうふく',
  '二千円': 'にせんえん', '千円': 'せんえん', '幾ら': 'いくら',
  '駅': 'えき', '道': 'みち', '水': 'みず', '右': 'みぎ', '左': 'ひだり',
  // Reise-Sätze in Kana (data/phrases.js → Satzkarten „Sprechen“, lib/sentences.js)
  '一度': 'いちど', '英語': 'えいご', '日本語': 'にほんご', '話せ': 'はなせ', '呼んで': 'よんで',
  '止めて': 'とめて', '停めて': 'とめて', '空港': 'くうこう', 'お勧め': 'おすすめ', '何ですか': 'なんですか',
  '何番線': 'なんばんせん', '肉': 'にく', '近い': 'ちかい', '地図': 'ちず', '切符': 'きっぷ',
  '払え': 'はらえ', '見て': 'みて', '袋': 'ふくろ', '病院': 'びょういん', '警察': 'けいさつ',
  '気分': 'きぶん', '悪い': 'わるい', '少し': 'すこし',
  // Stufe 12: übliche Schreibungen der Erkennung, die in den Szenen nicht als Kanji stehen.
  // Personenzahlen müssen hier stehen: „1人です“ klänge sonst zu 67 % wie 二人です.
  '暑い': 'あつい', '熱い': 'あつい', '綺麗': 'きれい', '9時': 'くじ', '9:00': 'くじ', '雪さん': 'ゆきさん',
  '1つ': 'ひとつ', '一つ': 'ひとつ', '2つ': 'ふたつ', '二つ': 'ふたつ', '3つ': 'みっつ', '三つ': 'みっつ',
  '1人': 'ひとり', '一人': 'ひとり', '2人': 'ふたり', '二人': 'ふたり',
  '3人': 'さんにん', '三人': 'さんにん', '4人': 'よにん', '四人': 'よにん',
}
// Dazu die Schreibungen aus den Szenen (data/dialogs.js: DIALOG_FURI) – so gilt jedes Wort,
// das dort mit Kanji gezeigt wird, auch gesprochen. Handgepflegte Einträge gehen vor.
for (const f of Object.values(DIALOG_FURI)) KANJI_KANA[furiText(f)] ??= furiReading(f)
// Yukis Name schreibt die Erkennung mal so, mal so.
for (const n of ['由紀', '有紀', '有希', '由貴', '由希', '友紀', '優希']) KANJI_KANA[n + 'さん'] = 'ゆきさん'
// Zahlwörter (2人, 九時, 一つ) nie mitten in einer größeren Zahl ersetzen: 12人 ist nicht „1ふたり“.
const NUM_KEY = /^[0-9一二三四五六七八九].*[人時つ]$/
const NUM_RE = k => new RegExp(`(^|[^0-9一二三四五六七八九十百])${k}`, 'g')
const KANJI_KEYS = Object.keys(KANJI_KANA).sort((a, b) => b.length - a.length)

export function normalizeJa(s) {
  // Ziffern in voller Breite (９時) zuerst auf einfache.
  let t = (s || '').replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
  for (const k of KANJI_KEYS) {
    t = NUM_KEY.test(k) ? t.replace(NUM_RE(k), (_, before) => before + KANJI_KANA[k]) : t.split(k).join(KANJI_KANA[k])
  }
  t = t.replace(/[\s　。、．，！？!?・…「」『』〜~]/g, '')
  // Katakana → Hiragana (ー bleibt), damit beide Seiten gleich verglichen werden.
  return t.replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60))
}

// Bigramm-Dice-Ähnlichkeit (0–1). Für kurze japanische Sätze robust genug und
// ohne Wörterbuch: geteilte Zeichenpaare zählen, egal wo sie stehen.
export function similarity(a, b) {
  if (!a || !b) return 0
  if (a === b) return 1
  if (a.length < 2 || b.length < 2) return 0
  const counts = new Map()
  for (let i = 0; i < b.length - 1; i++) {
    const g = b.slice(i, i + 2)
    counts.set(g, (counts.get(g) || 0) + 1)
  }
  let hits = 0
  for (let i = 0; i < a.length - 1; i++) {
    const g = a.slice(i, i + 2)
    const n = counts.get(g) || 0
    if (n > 0) { hits++; counts.set(g, n - 1) }
  }
  return (2 * hits) / (a.length + b.length - 2)
}

// Welche Antwortoption hat der Nutzer gesagt? Prüft alle Erkennungs-Alternativen
// gegen alle Optionen. option = null heißt: nichts sicher zuordenbar – dann soll
// die UI zum Nochmal-Sprechen oder Antippen auffordern, statt zu raten.
// Schwellen: klar ähnlich (≥ 0.55) UND deutlich vor der zweitbesten Option –
// sonst würde bei kurzen Antworten („みぎです" vs „たかいです") das gemeinsame
// です-Ende falsche Treffer produzieren.
export function matchSpoken(transcripts, options) {
  const heard = (transcripts[0] || '').trim()
  const scored = options
    .map(option => {
      const n = normalizeJa(option)
      const score = Math.max(0, ...transcripts.map(t => similarity(normalizeJa(t), n)))
      return { option, score }
    })
    .sort((a, b) => b.score - a.score)
  const [top, second] = scored
  const ambiguous = second && top.score - second.score < 0.15 && top.score < 0.999
  if (!top || top.score < 0.55 || ambiguous) return { option: null, heard }
  return { option: top.option, heard }
}
