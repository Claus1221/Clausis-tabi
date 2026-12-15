// ─── Satzbau-Kacheln und Ablenker ────────────────────────────────────────────
// Reine Funktionen (kein React). Zwei Aufgaben:
//   tokenize(satz)            – einen Satz in Bau-Kacheln zerlegen (für Satzkarten;
//                               Kapitel- und Grammatik-Sätze bringen ihre Kacheln mit)
//   distractorTiles(kacheln)  – 1–2 plausible, aber FALSCHE Zusatz-Kacheln (falsche
//                               Partikel bzw. Verbform), damit Satzbau nicht mehr nur
//                               „alle Kacheln in die richtige Reihenfolge“ ist
//
// Grundsatz der Ablenker: lieber einer zu wenig als einer, der eine ANDERE richtige
// Lösung ergäbe. Geprüft wird beim Bauen nur gegen die eine hinterlegte Lösung –
// wer 山は高いです statt 山が高いです baut, hätte grammatisch recht und würde doch
// als falsch gewertet. Deshalb:
//   • nur Kacheln, die nicht schon in der Lösung vorkommen;
//   • kein Tausch は↔が, に↔へ, から↔まで, も↔は (fast immer beides möglich);
//   • Partikel-Tausch nur in Satzarten, in denen der Tausch sicher falsch ist
//     (z. B. は/が → を nur bei です/あります/います ohne 好き, 分かる, 〜たい);
//   • keine Verneinung vor か (〜ませんか ist oft eine höfliche Frage/Einladung) und
//     kein です → でした vor か/ね/よ (どこでしたか, そうでしたね sind richtig);
//   • feste Wendungen (おねがいします, ください …) bleiben unangetastet.

// Satzzeichen und Leerraum trennen Kacheln, gehören aber nicht dazu.
const SEP = /[\s　。、，,.！？!?「」『』・…]+/

// Ganze Wörter, die nie weiter zerlegt werden (enden zufällig auf eine „Partikel“).
const WHOLE = new Set(['こんにちは', 'こんばんは', 'いっしょに', 'ちょっと', 'もっと', 'ください'])

// Endungen, die tokenize von hinten abtrennt – in dieser Reihenfolge versucht.
// ok(rest): darf hier getrennt werden? (rest = der Teil davor)
const TAILS = [
  { t: 'ください' },
  { t: 'か', ok: rest => /(です|ます|ません|ました|でした)$/.test(rest) },
  { t: 'ね', ok: rest => /(です|ます)$/.test(rest) },
  { t: 'よ', ok: rest => /(です|ます)$/.test(rest) },
  { t: 'でした' },
  { t: 'です' },
  { t: 'まで' },
  { t: 'から' },
  { t: 'は' },
  { t: 'が' },
  { t: 'を' },
  { t: 'に' },
  { t: 'へ' },
  // で nach ん ist meist die て-Form (よんで, のんで), keine Partikel.
  { t: 'で', ok: rest => !rest.endsWith('ん') },
]

function splitChunk(chunk) {
  if (WHOLE.has(chunk)) return [chunk]
  for (const { t, ok } of TAILS) {
    if (chunk.length > t.length && chunk.endsWith(t)) {
      const rest = chunk.slice(0, -t.length)
      if (!ok || ok(rest)) return [...splitChunk(rest), t]
    }
  }
  return [chunk]
}

// Satz → Kacheln: an Satzzeichen/Leerraum trennen, dann Partikeln, です/でした,
// Fragepartikel und ください hinten abtrennen. Ohne Satzzeichen in den Kacheln.
//   tokenize('すみません、えきは どこですか？') → ['すみません', 'えき', 'は', 'どこ', 'です', 'か']
export function tokenize(text) {
  return String(text || '').split(SEP).filter(Boolean).flatMap(splitChunk)
}

// ─── Ablenker ────────────────────────────────────────────────────────────────

// Feste Wendungen: nie in eine andere Verbform drehen.
// Kana- und Kanji-Schreibung (g23: ビール|を|3本|お願いします).
const FIXED = new Set(['おねがいします', 'お願いします', 'ありがとうございます', 'おはようございます', 'すみません', 'ください', '下さい', 'いただきます', '頂きます', 'たすかります', '助かります'])
const COPULA_OR_EXIST = new Set(['です', 'でした', 'あります', 'います', 'ありません', 'いません'])
// Prädikate, bei denen を statt は/が vorkommt oder umgangssprachlich durchgeht.
const OBJECT_OK = /(好き|すき|分か|わか|たい)/
// Verben, die einen Ort mit を nehmen (山を登る, 道を歩く …), und 撮る (写真に撮る =
// „im Foto festhalten“): dort ist に statt を nicht sicher falsch.
const ROUTE_VERBS = /(登|のぼ|歩|あるき|渡|わたり|曲が|まが|出ま|でま|撮|とっ|とり|とる)/
// Bitten und Potentialformen: „ホットを おねがいします“, „カードを はらえますか“ gingen auch.
const REQUEST = new Set(['おねがいします', 'お願いします', 'ください', '下さい'])
const POTENTIAL = /えます$/

// Kandidaten für eine Kachel an Position i (ohne Prüfung auf Dopplung).
function candidatesAt(tiles, i) {
  const t = tiles[i]
  const next = tiles[i + 1]
  const has = re => tiles.some(x => re.test(x))
  const hasCopulaOrExist = tiles.some(x => COPULA_OR_EXIST.has(x))
  const out = []
  // ── Partikeln ──
  if ((t === 'は' || t === 'が') && hasCopulaOrExist && !has(OBJECT_OK)) out.push('を')
  if (t === 'を' && !has(ROUTE_VERBS)) out.push('に')
  if (t === 'に' && tiles.some(x => x === 'います' || x === 'あります') && !/^(あり|い)ま/.test(next || '')) out.push('で')
  if (t === 'へ') out.push('で')
  if (t === 'で' && !tiles.some(x => REQUEST.has(x) || POTENTIAL.test(x))) out.push('を')
  // ── Verbformen ──
  if (!FIXED.has(t)) {
    if (t.endsWith('ません')) {
      if (next !== 'か') out.push(t.slice(0, -3) + 'ます')
    } else if (t.endsWith('ました')) {
      out.push(t.slice(0, -3) + 'ます')
    } else if (t.endsWith('ましょう')) {
      out.push(t.slice(0, -4) + 'ました')
    } else if (t.endsWith('ます') && t.length > 2) {
      const stem = t.slice(0, -2)
      if (next !== 'か') out.push(stem + 'ません')
      out.push(stem + 'ました')
    }
  }
  if (t === 'です' && next !== 'か' && next !== 'ね' && next !== 'よ') out.push('でした')
  if (t === 'でした') out.push('です')
  return out
}

// Alle möglichen Ablenker zu einer Lösung (ohne Kacheln, die in der Lösung stehen).
export function distractorCandidates(answerTiles) {
  const tiles = (answerTiles || []).filter(Boolean)
  const inAnswer = new Set(tiles)
  const seen = new Set()
  const out = []
  tiles.forEach((_, i) => {
    for (const c of candidatesAt(tiles, i)) {
      if (!c || inAnswer.has(c) || seen.has(c)) continue
      seen.add(c); out.push(c)
    }
  })
  return out
}

// 0 bis `max` Ablenker (Standard 2), mit `rng` gewählt (deterministisch testbar).
// Gibt es keinen sicheren Kandidaten, bleibt es bei der Lösung allein.
export function distractorTiles(answerTiles, { rng = Math.random, max = 2 } = {}) {
  const c = distractorCandidates(answerTiles)
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[c[i], c[j]] = [c[j], c[i]]
  }
  return c.slice(0, Math.max(0, max))
}
