// ─── Furigana-Schreibweise ───────────────────────────────────────────────────
// „駅(えき)は どこですか？“ – die Lesung steht in Klammern direkt hinter den Kanji, auch hinter
// Ziffern und Abkürzungen (1,280円(…), ICカード(…)). Reine Funktionen; gezeichnet wird in
// lib/furigana.jsx. Klammern ohne Kanji, Ziffer oder Großbuchstaben davor bleiben Text.
const RUBY = /((?:[0-9][0-9,]*|[A-Z]+[ァ-ヶー]*)?[一-龯々〆ヶ]*)\(([ぁ-ゖァ-ヶー]+)\)/g

// → [{ t, r? }] in Reihenfolge; r = Lesung
export function parseFuri(s) {
  const out = []
  let last = 0
  for (const m of String(s || '').matchAll(RUBY)) {
    if (!m[1]) continue
    if (m.index > last) out.push({ t: s.slice(last, m.index) })
    out.push({ t: m[1], r: m[2] })
    last = m.index + m[0].length
  }
  if (last < (s || '').length) out.push({ t: s.slice(last) })
  return out
}
// Nur die Schreibung („駅は どこですか？“) bzw. nur die Lesung („えきは どこですか？“).
export const furiText = s => parseFuri(s).map(p => p.t).join('')
export const furiReading = s => parseFuri(s).map(p => p.r || p.t).join('')
