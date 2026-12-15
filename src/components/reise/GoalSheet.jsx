import { C, JP } from '../../theme.js'
import { CHAPTER_BY_ID } from '../../data/chapters.js'
import { pathNodeMeta } from '../../lib/path.js'
import { goalRecap } from '../../lib/goalRecap.js'
import { chapterStarsShown, chapterStarsFaded } from '../../lib/chapters.js'
import { stageStamps, isStamped } from '../../lib/stageCheck.js'
import { Btn, Stars } from '../ui.jsx'
import { SheetFrame, SheetHead } from './StationSheet.jsx'

// ─── Rückschau am Ziel (z. B. Gipfel 富士山) ─────────────────────────────────
// Antippen des Ziel-Knotens auf der Karte (Stufe 9). Erreicht: Welten, Kapitel mit
// Sternen, gemeisterte Szenen, gelernte Sätze. Noch gesperrt: was bis dorthin fehlt.
// Daten: lib/goalRecap.js; Etappen mit Stempel (lib/stageCheck.js: stageStamps) tragen 印.
const MISSING_MAX = 5

export function GoalSheet({ node, path, progress, settings, onClose }) {
  const stamps = stageStamps(progress, settings, { path })
  const hasStamp = world => { const h = path.find(n => n.world === world); return !!h && isStamped(stamps[h.etappe || h.world]) }
  const meta = pathNodeMeta(node)
  const r = goalRecap(path, node.id, progress, id => chapterStarsShown(CHAPTER_BY_ID[id], progress))
  const small = { fontSize: 11, color: C.textMuted, fontWeight: 700, letterSpacing: 0.5, margin: '12px 0 4px' }
  return (
    <SheetFrame label={meta.label} onClose={onClose}>
      <SheetHead meta={meta} />
      {r && (
        <div data-testid="goal-recap" style={{ marginBottom: 18, maxHeight: '55vh', overflowY: 'auto' }}>
          {r.worlds.length > 0 && (
            // Deutscher Untertitel vorn (Anfänger lesen 文の基本 noch nicht), Name klein dahinter.
            <div style={{ fontSize: 13, color: C.indigo, marginBottom: 6, lineHeight: 1.5 }}>
              {r.worlds.map((w, i) => (
                <span key={i}>{i > 0 && ' · '}{hasStamp(w.world) && <span title="gestempelt" style={{ fontFamily: JP, fontSize: 11, color: C.shu }}>印 </span>}{w.sub || w.world}{w.sub && <span style={{ fontFamily: JP, fontSize: 11, color: C.textMuted }}> {w.world}</span>}</span>
              ))}
            </div>
          )}
          {r.reached ? (<>
            <div style={{ fontSize: 14, fontWeight: 700, color: C.matcha }}>Geschafft! 🎉</div>
            {r.sentences > 0 && (
              <p style={{ fontSize: 13, color: C.sumi, margin: '4px 0 0' }}>💬 {r.sentences} {r.sentences === 1 ? 'Satz' : 'Sätze'} gelernt</p>
            )}
          </>) : (<>
            <div style={{ fontSize: 14, fontWeight: 700, color: C.textMuted }}>
              🔒 Noch {r.missing.length} {r.missing.length === 1 ? 'Station' : 'Stationen'} bis hierher
            </div>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13, color: C.sumi, lineHeight: 1.6 }}>
              {r.missing.slice(0, MISSING_MAX).map((m, i) => <li key={i}>{m}</li>)}
              {r.missing.length > MISSING_MAX && <li style={{ color: C.textMuted }}>und {r.missing.length - MISSING_MAX} weitere</li>}
            </ul>
          </>)}
          {r.chapters.length > 0 && (<>
            <div style={small}>KAPITEL</div>
            {r.chapters.map(c => (
              <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 13, color: C.sumi, padding: '2px 0' }}>
                <span>{c.title}</span><Stars count={c.stars} size={12} faded={chapterStarsFaded(CHAPTER_BY_ID[c.id], progress)} />
              </div>
            ))}
          </>)}
          {r.scenes.length > 0 && (<>
            <div style={small}>SZENEN GEMEISTERT</div>
            <div style={{ fontSize: 13, color: C.sumi }}>{r.scenes.map(s => s.title).join(' · ')}</div>
          </>)}
          {!r.reached && r.sentences > 0 && (
            <p style={{ fontSize: 13, color: C.sumi, margin: '10px 0 0' }}>💬 Bisher {r.sentences} {r.sentences === 1 ? 'Satz' : 'Sätze'} gelernt</p>
          )}
        </div>
      )}
      <Btn variant="ghost" onClick={onClose} style={{ width: '100%' }}>Schließen</Btn>
    </SheetFrame>
  )
}
