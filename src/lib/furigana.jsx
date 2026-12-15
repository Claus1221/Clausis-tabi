import { parseFuri } from './furi.js'

// Zeichnet „駅(えき)は どこですか？“ mit Lesung über den Kanji (Schreibweise: lib/furi.js).
export function renderFuri(s) {
  return parseFuri(s).map((p, i) => (p.r
    ? <ruby key={i}>{p.t}<rt style={{ fontSize: '0.5em', color: '#6B6660', fontWeight: 400 }}>{p.r}</rt></ruby>
    : <span key={i}>{p.t}</span>))
}
// Lesbare Klammern für die Sprachausgabe entfernen (Kanji bleiben stehen).
export function furiPlain(s) { return s.replace(/\([^)]*\)/g, '') }

export const HAS_JP = /[぀-ヿ一-龯]/
