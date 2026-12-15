import { C } from '../../theme.js'
import { Btn } from '../ui.jsx'
import { SheetFrame } from './StationSheet.jsx'

// ─── Einmaliger Hinweis nach der Neuordnung der Reise (Stufe 10) ─────────────
// Wann er erscheint, entscheidet lib/reorder.js: showReorderNote; gemerkt wird er in
// settings.seenReorder (screens/reise.jsx).
export function ReorderSheet({ onClose }) {
  const p = { fontSize: 14, color: C.sumi, lineHeight: 1.6, margin: '0 0 10px' }
  return (
    <SheetFrame label="Deine Reise wurde neu geordnet" onClose={onClose}>
      <div data-testid="reorder-note">
        <h3 style={{ fontSize: 17, color: C.indigo, lineHeight: 1.4, margin: '0 0 12px' }}>Deine Reise wurde neu geordnet – nichts ist verloren.</h3>
        <p style={p}>Die Reise besteht jetzt aus zehn Etappen nach Alltagssituationen: vom Ankommen über Essen und Bahnfahren bis zum Abschied.</p>
        <p style={p}>Auf dem Weg, den du schon hinter dir hast, können Stationen mit „NEU“ auftauchen. Du kannst sie nachholen, musst aber nicht – es geht dort weiter, wo du warst.</p>
        <p style={{ ...p, marginBottom: 18 }}>Der Fuji ist jetzt ein Ausflug nach den Tokyo-Etappen.</p>
      </div>
      <Btn onClick={onClose} style={{ width: '100%' }}>Verstanden</Btn>
    </SheetFrame>
  )
}
