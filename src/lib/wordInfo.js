import { DIALOG_LEX, DIALOG_FURI } from '../data/dialogs.js'
import { WORD_BLOCKS, WORD_BY_KANJI } from '../data/words.js'
import { CHAPTER_WORD } from '../data/chapters.js'
import { GLOSSARY } from '../data/glossary.js'
import { parseFuri } from './furi.js'

// ─── Wortkarte: was steckt in einem Wort? ────────────────────────────────────
// Reine Funktionen (kein React) für components/WordCard.jsx: Nach der Auflösung lässt sich
// jedes Wort eines Satzes antippen und zeigt Lesung, Umschrift, Bedeutung und Aufbau.
// Ein „Wort“ ist dabei eine Bau-Kachel (lib/sentences.js: sentenceTiles bzw. step.answer) –
// die Zerlegung, die man beim Bauen selbst gesehen hat.

const KANA = /^[ぁ-ゖァ-ヺー]+$/
const LATIN = /^[a-zA-Z ]+$/

// Wort-Beispielsätze (data/words.js) bringen ihre Tokens mit t/r/de/b mit – ein zweites,
// Kanji-geschriebenes Lexikon. Erster Treffer gewinnt (die Tokens sind einheitlich gepflegt).
const EX_TOKENS = {}
WORD_BLOCKS.forEach(b => b.words.forEach(w => (w.ex?.tokens || []).forEach(t => {
  if (t.de && !EX_TOKENS[t.t]) EX_TOKENS[t.t] = t
})))

// → { t, reading (Kana oder null), romaji, de, b } oder null, wenn das Wort nirgends steht.
// Reihenfolge: Glossar (eigens für die Wortkarte, data/glossary.js) → Szenen-Lexikon →
// Wort-Beispielsätze → Wortliste → Kapitel-Vokabeln.
export function lookupWord(t) {
  if (!t) return null
  const g = GLOSSARY[t], lex = DIALOG_LEX[t], ex = EX_TOKENS[t], w = WORD_BY_KANJI[t], cw = CHAPTER_WORD[t]
  const de = g?.de || lex?.de || ex?.de || w?.de || cw?.de
  if (!de) return null
  const b = g?.b || lex?.b || ex?.b || guessB(t, !!w)
  // Lesung in Kana: das Wort selbst, wenn es schon Kana ist; sonst die gepflegte Lesung.
  // (Das Szenen-Lexikon trägt in r teils eine ANZEIGE-Umschrift – は → „wa“ –, keine Kana.)
  const kanaOf = r => (r && KANA.test(r) ? r : null)
  const reading = KANA.test(t) ? t : (kanaOf(g?.r) || kanaOf(ex?.r) || w?.kana || kanaOf(cw?.reading) || kanaOf(lex?.r))
  const shown = lex?.r && LATIN.test(lex.r) ? lex.r : null
  return { t, reading, romaji: shown || (reading ? kanaToRomaji(reading, t) : ''), de, b }
}

// Wortart, wo keine Quelle eine mitbringt (Wortliste, Kapitel-Vokabeln): nur, was sich aus der
// Form sicher ablesen lässt – sonst lieber nichts als ein falsches „Nomen“ an einem Verb.
function guessB(t, fromWordList) {
  if (/ません$/.test(t)) return 'Verb, höflich, verneint (～ません)'
  if (/ます$/.test(t)) return 'Verb, höflich (～ます)'
  if (/[一-龯々]い$/.test(t)) return 'い-Adjektiv'
  if (fromWordList || /^[一-龯々ァ-ヺー]+$/.test(t)) return 'Nomen'
  return ''
}

// Ein Token mit eigenen Angaben (Beispielsätze der Wortliste, Grammatik-Beispiele, Story-
// Zeilen: { t, r?, de, b? }) als Wortkarten-Info. Die Angaben des Tokens gehen vor – sie
// sind für genau diesen Satz geschrieben –, das Lexikon füllt nur Lücken (Lesung, Aufbau).
export function tokenInfo(tok) {
  if (!tok?.de) return null
  const t = tok.t
  const lex = lookupWord(t)
  const reading = KANA.test(t) ? t : (tok.r && KANA.test(tok.r) ? tok.r : lex?.reading || null)
  const romaji = tok.r && LATIN.test(tok.r) ? tok.r : reading ? kanaToRomaji(reading, t) : ''
  return { t, reading, romaji, de: tok.de, b: tok.b || lex?.b || '' }
}

// Furigana-Teile für ein Kanji-Wort mit Kana-Lesung: gleiche Kana vorn und hinten bleiben
// ohne Lesung stehen (見えます/みえます → 見(み)えます, お茶/おちゃ → お茶(ちゃ)).
// → [{ t, r? }]; ohne Kanji oder ohne Kana-Lesung einfach [{ t }].
export function tokenRuby(t, r) {
  if (!t || !r || !KANA.test(r) || !KANJI_RE.test(t)) return [{ t }]
  // Abwechselnd Kanji- und Kana-Stücke; die Kana-Stücke müssen genau so in der Lesung
  // stehen (乗り換え/のりかえ → 乗(の)り換(か)え, 朝ご飯/あさごはん → 朝(あさ)ご飯(はん)).
  const runs = t.match(/[一-龯々〆ヶ]+|[^一-龯々〆ヶ]+/g)
  const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const m = r.match(new RegExp('^' + runs.map(x => (KANJI_RE.test(x) ? '(.+?)' : `(${esc(x)})`)).join('') + '$'))
  if (!m) return [{ t, r }]
  return runs.map((x, i) => (KANJI_RE.test(x) ? { t: x, r: m[i + 1] } : { t: x }))
}
const KANJI_RE = /[一-龯々〆ヶ]/

// Was die Sprachausgabe für das einzelne Wort bekommt: Partikeln mit Sprech-Lesung
// (alleinstehendes は liest die Stimme sonst „ha“), sonst die Kana-Lesung.
export function wordSpeech(info) {
  if (!info) return ''
  if (info.t === 'は') return 'わ'
  if (info.t === 'へ') return 'え'
  const r = info.reading || info.t
  const ws = r.match(WA_START)
  return ws ? ws[1] + 'わ' + ws[2] : r
}

// Kanji-Schreibung zu einem Kana-Wort (Szenen-Lexikon, data/dialogs.js: DIALOG_FURI) für
// die große Anzeige auf der Karte: えき → 駅 mit Lesung. → Furigana-String oder null.
export const wordFuri = t => DIALOG_FURI[t] || null

// ─── Kana → Hepburn-Umschrift ────────────────────────────────────────────────
const BASE = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so', た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no', は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo', や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro', わ: 'wa', を: 'o', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go', ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do', ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po', ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o', ゔ: 'vu',
}
// Kleine ゃゅょ (und ぁぃぅぇぉ in Katakana-Lautkombinationen wie ティ, ファ, チェ).
const SMALL = { ゃ: 'ya', ゅ: 'yu', ょ: 'yo' }
const SMALL_V = { ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' }
const WA_END = /(こんにちは|こんばんは|には|では)$/
const WA_START = /^(で|に|)は((?:ありま|いけま|ない$|ないで).*)$/
const toHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))

// Einfache Hepburn-Umschrift: しゃ → sha, っ → Doppelkonsonant, ー → Vokal verlängert.
// `word`: der geschriebene Text – steht eine Partikel allein (は/へ/を), gilt ihre Aussprache.
export function kanaToRomaji(kana, word = kana) {
  if (word === 'は') return 'wa'
  if (word === 'へ') return 'e'
  // Grüße und Partikel-Paare, die auf die Partikel は enden: こんにちは → konnichiwa.
  if (WA_END.test(word) && kana === word) return kanaToRomaji(kana.slice(0, -1)) + 'wa'
  // Partikel は vorn in einer Fügung: ではありません → dewa arimasen, はいけません → wa ikemasen.
  const ws = kana === word && word.match(WA_START)
  if (ws) return kanaToRomaji(ws[1]) + 'wa ' + kanaToRomaji(ws[2])
  const s = toHira(String(kana || ''))
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i], next = s[i + 1]
    if (c === 'っ') {
      const r = syllable(s, i + 1)
      if (r) out += r.text.startsWith('ch') ? 't' : r.text[0]
      continue
    }
    if (c === 'ー') { out += out.slice(-1); continue }
    const r = syllable(s, i)
    if (!r) { out += c; continue }
    // ん vor Vokal oder や-Reihe: n' (きんえん → kin'en)
    if (c === 'ん' && next && /^[aiueoy]/.test(syllable(s, i + 1)?.text || '')) { out += "n'"; continue }
    out += r.text
    i += r.len - 1
  }
  return out
}
function syllable(s, i) {
  const c = s[i], n = s[i + 1]
  if (!BASE[c]) return null
  const base = BASE[c]
  if (n && SMALL[n] && /i$/.test(base)) {
    const stem = base === 'shi' ? 'sh' : base === 'chi' ? 'ch' : base === 'ji' ? 'j' : base.slice(0, -1)
    // しゃ → sha, ちゃ → cha, じゃ → ja (ohne y); sonst ひゃ → hya, きゃ → kya
    return { text: stem + SMALL[n].slice(stem === 'sh' || stem === 'ch' || stem === 'j' ? 1 : 0), len: 2 }
  }
  if (n && SMALL_V[n] && c !== 'ん') {
    const head = base === 'fu' ? 'f' : base === 'chi' ? 'ch' : base === 'shi' ? 'sh' : base === 'ji' ? 'j' : base === 'te' ? 't' : base === 'de' ? 'd' : base === 'u' ? 'w' : base.slice(0, -1)
    return { text: head + SMALL_V[n], len: 2 }
  }
  return { text: base, len: 1 }
}

// ─── Satz in Wörter zerlegen, mit Furigana ───────────────────────────────────
// display: der angezeigte Satz – mit Furigana („駅(えき)は どこですか？“, lib/furi.js) oder
// schlicht („これは山です。“). tiles: die Wörter in der Schreibung OHNE Furigana-Kanji, also
// in der Lesung, wo der Satz Furigana hat (Szenen und Alltagssätze stehen in Kana), sonst so
// wie im Satz. Leerzeichen und Satzzeichen zwischen den Wörtern bleiben nicht antippbar.
// → [{ parts: [{ t, r? }], key: Kachel | null }] in Reihenfolge; Teile mit r = Kanji + Lesung.
// Überdeckt ein Kanji-Wort zwei Kacheln (selten), werden sie zu einem Wort zusammengefasst
// (key = beide Kacheln hintereinander). Findet sich eine Kachel nicht im Satz, endet die
// Zerlegung dort und der Rest bleibt untippbarer Text – lieber zu wenig antippbar als falsch.
export function segmentWords(display, tiles) {
  // Atome: ein Zeichen schlichter Text oder ein ganzes Kanji-mit-Lesung-Stück.
  const atoms = []
  for (const p of parseFuri(display)) {
    if (p.r) atoms.push({ t: p.t, r: p.r, base: p.r })
    else for (const ch of p.t) atoms.push({ t: ch, base: ch })
  }
  const base = atoms.map(a => a.base).join('')
  // Kachel-Spannen im Grundtext suchen (der Reihe nach).
  const spans = []
  let cur = 0
  for (const tile of tiles || []) {
    const at = base.indexOf(tile, cur)
    if (at < 0 || /[^\s　。、，,.！？!?「」『』・…]/.test(base.slice(cur, at))) break
    spans.push({ start: at, end: at + tile.length, key: tile })
    cur = at + tile.length
  }
  const out = []
  let pos = 0, si = 0
  const push = (atom, key) => {
    const last = out[out.length - 1]
    const part = atom.r ? { t: atom.t, r: atom.r } : { t: atom.t }
    if (last && last.key === key && key !== null && last.span === si) {
      const lp = last.parts[last.parts.length - 1]
      if (!part.r && !lp.r) lp.t += part.t; else last.parts.push(part)
    } else if (last && key === null && last.key === null) {
      const lp = last.parts[last.parts.length - 1]
      if (!part.r && !lp.r) lp.t += part.t; else last.parts.push(part)
    } else out.push({ parts: [part], key, span: si })
  }
  for (const atom of atoms) {
    const a0 = pos, a1 = pos + atom.base.length
    pos = a1
    while (si < spans.length && spans[si].end <= a0) si++
    const sp = spans[si]
    if (!sp || a1 <= sp.start) { push(atom, null); continue }
    if (a1 > sp.end) {
      // Atom ragt in die nächste(n) Kachel(n): zusammenfassen.
      let sj = si
      while (sj + 1 < spans.length && spans[sj].end < a1) sj++
      // Reicht das Stück über die letzte gefundene Kachel hinaus, passt die Zerlegung nicht:
      // untippbar lassen statt die kürzere Kachel zu zeigen.
      if (spans[sj].end < a1) { spans.splice(si); push(atom, null); continue }
      const merged = { start: sp.start, end: spans[sj].end, key: spans.slice(si, sj + 1).map(s => s.key).join('') }
      spans.splice(si, sj - si + 1, merged)
      // Bereits begonnenes Wort derselben Spanne auf den neuen Schlüssel umstellen.
      const last = out[out.length - 1]
      if (last && last.span === si && last.key === sp.key) last.key = merged.key
      push(atom, merged.key)
      continue
    }
    push(atom, sp.key)
  }
  return out.map(({ parts, key }) => ({ parts, key }))
}

// Wörter einer Satzkarte (lib/sentences.js: sentenceInfo) – so, wie die Rückseite den Satz
// zeigt: mit Furigana, wo es sie gibt. Die Kacheln stehen in der Schreibung von jp.
export const sentenceSegments = s => (s ? segmentWords(s.furi || s.jp, s.tiles) : [])
