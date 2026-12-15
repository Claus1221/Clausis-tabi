import { C, JP } from '../../theme.js'

// ─── Eki-Stempel (Hanko-Optik) einer Etappe ──────────────────────────────────
// Runder Stempel mit dem Ortskanji (data/stages.js: place) und einem Fortschrittsring.
// Nur Anzeige; genutzt von der Etappen-Übersicht und dem Etappen-Check.
// look: 'stamped' rot · 'faded' verblasst (auffrischen) · 'ready' goldener Rand (Stempel
// abholen) · 'current' hervorgehoben · 'started' · 'locked' blass
const LOOK = {
  stamped: { fill: C.shu, edge: '#B23A2B', text: '#fff' },
  faded: { fill: '#EDC4BC', edge: '#D9A097', text: '#8E2C20' },
  ready: { fill: '#FFF8E6', edge: '#C9A040', text: '#7A5A14' },
  current: { fill: '#fff', edge: C.shu, text: C.shu },
  started: { fill: '#fff', edge: C.indigo, text: C.indigo },
  locked: { fill: '#F3EFE4', edge: '#CFC7B2', text: '#8B857B' },
}

// Ortsname in Stempel-Zeilen: zwei Zeichen untereinander, vier als 2 × 2.
export function stampLines(place) {
  const ch = [...String(place || '')]
  if (ch.length <= 2) return ch
  const half = Math.ceil(ch.length / 2)
  return [ch.slice(0, half).join(''), ch.slice(half).join('')]
}

// Welches Aussehen passt zu Stempel- und Etappen-Zustand (lib/overview.js)?
export const stampLook = ({ stamp, state }) =>
  stamp === 'stamped' || stamp === 'faded' || stamp === 'ready' ? stamp
    : state === 'current' ? 'current' : state === 'locked' ? 'locked' : 'started'

export function Stamp({ place, look = 'stamped', done, total, size = '100%', style }) {
  const k = LOOK[look] || LOOK.locked
  const lines = stampLines(place)
  const wide = Math.max(1, ...lines.map(l => [...l].length))
  const fs = lines.length === 1 ? 20 : wide > 1 ? 11.5 : 15
  const ring = 2 * Math.PI * 26
  const share = total > 0 ? Math.min(1, done / total) : 0
  return (
    <svg viewBox="0 0 56 56" width={size} height={size} style={{ display: 'block', ...style }} aria-hidden="true">
      {total > 0 && (<>
        <circle cx="28" cy="28" r="26" fill="rgba(239,235,224,0.9)" stroke="#D5CDB8" strokeWidth="3" />
        {share > 0 && (
          <circle cx="28" cy="28" r="26" fill="none" stroke={C.matcha} strokeWidth="3" strokeLinecap={share < 1 ? 'round' : 'butt'}
            strokeDasharray={`${Math.round(ring * share * 10) / 10} ${Math.round(ring * 10) / 10}`} transform="rotate(-90 28 28)" />
        )}
      </>)}
      <circle cx="28" cy="28" r="21.5" fill={k.fill} stroke={k.edge} strokeWidth={look === 'ready' || look === 'current' ? 3 : 1.5} />
      {(look === 'stamped' || look === 'faded') && <circle cx="28" cy="28" r="18.6" fill="none" stroke={k.text} strokeOpacity="0.55" strokeWidth="1" />}
      {lines.map((l, i) => (
        <text key={i} x="28" y={28 + (i - (lines.length - 1) / 2) * (fs + 0.5)} textAnchor="middle" dominantBaseline="central"
          fontFamily={JP} fontSize={fs} fontWeight="700" fill={k.text}>{l}</text>
      ))}
    </svg>
  )
}
