import { useState, useMemo, useRef, useEffect } from 'react'
import { C, JP } from '../../theme.js'
import { CHAPTER_BY_ID } from '../../data/chapters.js'
import { PATH } from '../../data/path.js'
import { speak } from '../../lib/speech.js'
import { chapterStarsShown } from '../../lib/chapters.js'
import { formatStars } from '../../lib/path.js'
import { isStamped, isEarlyStamp, EARLY_STAMP_NOTE } from '../../lib/stageCheck.js'
import { overviewStages, detourStages, stagePoint, legPath, VIEW } from '../../lib/overview.js'
import { Btn } from '../ui.jsx'
import { Stamp, stampLook } from './Stamp.jsx'

// ─── Etappen-Übersicht (Stufe 11) ────────────────────────────────────────────
// Die ganze Reise auf einen Blick: stilisierte Honshu-Karte mit zehn Eki-Stempeln (Daten:
// lib/overview.js). Öffnet bildschirmfüllend über „🗺 Übersicht“ im Reise-Kopf; die Spur
// (JourneyMap) bleibt die Standardansicht. Bewusst KEINE eigene Detailspur je Etappe
// (StageTrail aus dem Konzept): Die Spur ist seit den Stufen 8/9 kompakt – erledigte
// Etappen eingeklappt, ferne im Nebel –, und so bleibt es bei einer Stelle, die
// Stationen zeichnet und startet.
//   onStage(stage)  „Zur Etappe“: Übersicht schließen, Etappe aufklappen, hinscrollen
//   onCheck(node)   „Stempel abholen“/„Stempel auffrischen“: den Etappen-Check starten
//   comeback        Wiedereinstieg offen → gepunkteter Rückweg über die letzten Etappen
//   initialStage    vorausgewählte Etappe (Tests); sonst die aktuelle

// Stilisierte Küste (keine genaue Karte): Nordosten oben rechts, Südwesten unten links.
const HONSHU = 'M300,6 C332,18 338,60 330,104 C326,140 346,190 342,232 C340,262 352,284 338,312 C324,336 350,380 336,418 C316,456 262,440 236,466 C210,490 176,474 150,490 C118,506 78,492 50,470 C20,446 14,404 22,366 C30,328 56,318 66,284 C76,252 84,226 94,196 C104,170 92,132 108,86 C118,50 150,32 184,30 C226,30 258,-4 300,6 Z'

const STATUS = {
  stamped: ['印 gestempelt', C.shu],
  faded: ['印 verblasst – auffrischen', '#8E2C20'],
  ready: ['Alle Stationen geschafft – der Stempel wartet', '#7A5A14'],
  current: ['Hier bist du gerade', C.shu],
  started: ['unterwegs', C.indigo],
  locked: ['🔒 kommt noch', C.textMuted],
}
const statusOf = s => STATUS[stampLook(s)]

export function JourneyOverview({ path = PATH, progress, settings, comeback = false, onStage, onCheck, onClose, initialStage = null }) {
  const view = useMemo(
    () => overviewStages(progress, settings, { path, starsOf: id => chapterStarsShown(CHAPTER_BY_ID[id], progress) }),
    [path, progress, settings],
  )
  const { stages, current } = view
  const [selected, setSelected] = useState(initialStage)
  const sel = stages.find(s => s.id === selected) || stages[current]
  // Auf kleinen Geräten ragt die Karte unter das Feld: einmal zur gewählten Etappe rollen.
  const startRef = useRef(null)
  useEffect(() => {
    try { startRef.current?.scrollIntoView({ block: 'center' }) } catch (e) { /* egal */ }
  }, [])
  const pts = stages.map(s => stagePoint(s.stage))
  // Leichter Schwung, abwechselnd nach links und rechts.
  const leg = i => legPath(pts[i - 1], pts[i], i % 2 ? 12 : -12)
  const legs = stages.slice(1).map((_, j) => j + 1)
  const detour = comeback ? detourStages(view) : []
  const [hereX, hereY] = pts[current]
  const pct = ([x, y]) => ({ left: `${(x / VIEW.W) * 100}%`, top: `${(y / VIEW.H) * 100}%` })
  const stamped = isStamped(sel.stamp)
  const [statusText, statusColor] = statusOf(sel)
  const checkLabel = { ready: '印 Stempel abholen', faded: '印 Stempel auffrischen' }[sel.stamp]

  return (
    <div role="dialog" aria-label="Etappen-Übersicht" data-testid="journey-overview"
      style={{ position: 'fixed', inset: 0, background: C.washi, display: 'flex', flexDirection: 'column', zIndex: 100 }}>
      <div style={{ padding: '12px 16px', background: '#fff', borderBottom: `1px solid ${C.washiDark}`, display: 'flex', alignItems: 'center', gap: 10 }}>
        <button onClick={onClose} aria-label="Schließen" style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: C.textMuted }}>✕</button>
        <h3 style={{ fontSize: 15, color: C.indigo, flex: 1, margin: 0 }}>🗺 Deine Reise</h3>
        <span style={{ fontSize: 12, color: C.textMuted }}>{stages.filter(s => isStamped(s.stamp)).length} / {stages.length} gestempelt</span>
      </div>

      <div style={{ flex: 1, overflow: 'auto', background: '#DFE7EA' }}>
        <div style={{ position: 'relative', width: '100%', maxWidth: 480, margin: '0 auto', aspectRatio: `${VIEW.W} / ${VIEW.H}` }}>
          <svg viewBox={`0 0 ${VIEW.W} ${VIEW.H}`} width="100%" height="100%" style={{ position: 'absolute', inset: 0, display: 'block' }} aria-hidden="true">
            <path d={HONSHU} fill="#EDE8DA" stroke="#CFC7B2" strokeWidth="1.5" />
            {/* kleiner Fuji neben seiner Etappe */}
            <polygon points="146,306 172,264 198,306" fill="#C5CFD6" />
            <polygon points="163,279 172,264 181,279 176,282 172,277 168,282" fill="#F7F5EF" />
            {legs.map(i => (
              <path key={i} data-leg={i <= current ? 'done' : 'ahead'} d={leg(i)} fill="none" strokeLinecap="round"
                stroke={i <= current ? C.shu : '#A79F8C'} strokeWidth={i <= current ? 4 : 2.5} strokeDasharray={i <= current ? undefined : '3 8'} />
            ))}
            {detour.map((to, k) => (
              <path key={`back-${to}`} data-detour={stages[to].id} fill="none" stroke={C.indigo} strokeWidth="3.5" strokeLinecap="round" strokeDasharray="0.5 8"
                d={legPath(pts[k === 0 ? current : detour[k - 1]], pts[to], 46)} />
            ))}
          </svg>

          {stages.map((s, i) => (
            <div key={s.id} ref={sel.id === s.id ? startRef : null} style={{ position: 'absolute', ...pct(pts[i]), width: '15.5%', transform: 'translate(-50%, -50%)' }}>
              <button type="button" data-stage={s.id} data-look={stampLook(s)} onClick={() => setSelected(s.id)} aria-pressed={sel.id === s.id}
                aria-label={`Etappe ${i + 1}: ${s.stage.title}, ${statusOf(s)[0]}, ${s.done} von ${s.total} Stationen`}
                style={{
                  display: 'block', width: '100%', aspectRatio: '1', padding: 0, border: 'none', borderRadius: '50%', background: 'none', cursor: 'pointer',
                  boxShadow: sel.id === s.id ? `0 0 0 3px ${C.indigo}66` : i === current ? `0 0 0 6px ${C.shu}26` : 'none',
                }}>
                <Stamp place={s.stage.place} look={stampLook(s)} done={s.done} total={s.total} />
              </button>
              <span aria-hidden="true" style={{
                position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)', marginTop: 3, whiteSpace: 'nowrap', pointerEvents: 'none',
                fontSize: 10, lineHeight: 1.3, fontWeight: 600, color: s.state === 'locked' ? C.textMuted : C.sumi, background: 'rgba(239,235,224,0.88)', borderRadius: 6, padding: '0 5px',
              }}>{s.stage.title}</span>
            </div>
          ))}

          <div data-testid="here-pin" aria-hidden="true" style={{ position: 'absolute', ...pct([hereX, hereY - 30]), transform: 'translate(-50%, -100%)', pointerEvents: 'none' }}>
            <span style={{ display: 'block', background: C.shu, color: '#fff', fontSize: 10, fontWeight: 700, borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap', boxShadow: '0 2px 5px rgba(33,31,27,0.3)' }}>Du bist hier</span>
            <span style={{ display: 'block', width: 0, height: 0, margin: '0 auto', borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderTop: `6px solid ${C.shu}` }} />
          </div>
        </div>
      </div>

      <div data-testid="stage-panel" style={{ background: '#fff', borderTop: `1px solid ${C.washiDark}`, boxShadow: '0 -8px 20px -16px rgba(33,31,27,0.5)' }}>
        <div style={{ maxWidth: 480, boxSizing: 'border-box', margin: '0 auto', padding: '12px 16px calc(14px + env(safe-area-inset-bottom))' }}>
          {detour.length > 0 && <p style={{ fontSize: 12, fontWeight: 600, color: C.indigo, margin: '0 0 6px' }}>↩ Kurz zurück, dann weiter – der gepunktete Rückweg zeigt, was du gerade auffrischst.</p>}
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontFamily: JP, fontSize: 14, color: C.indigo }}>{sel.stage.place}</span>
            <span style={{ fontSize: 16, fontWeight: 700, color: C.sumi, flex: 1 }}>{sel.stage.title}</span>
            <span style={{ fontSize: 12, fontWeight: 700, color: C.textMuted, whiteSpace: 'nowrap' }}>{sel.done}/{sel.total}{sel.stars != null && ` · ⭐ ${formatStars(sel.stars)}`}</span>
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: statusColor, margin: '2px 0 6px' }}>{statusText}</div>
          {sel.stamp === 'faded'
            ? <p style={{ fontSize: 12, color: C.textMuted, lineHeight: 1.45, margin: '0 0 6px' }}>Ein bestandener Etappen-Check macht ihn wieder frisch.</p>
            : isEarlyStamp(sel.id, sel.stamp, progress) && <p style={{ fontSize: 12, color: C.textMuted, lineHeight: 1.45, margin: '0 0 6px' }}>{EARLY_STAMP_NOTE}</p>}
          <div style={{ fontSize: 14, color: C.sumi, lineHeight: 1.45 }}>{stamped ? sel.stage.canDo : `Ziel: ${sel.stage.canDo}`}</div>
          <button onClick={() => speak(sel.say)} aria-label={`Anhören: ${sel.stage.canDoJp}`}
            style={{ display: 'block', background: 'none', border: 'none', padding: '6px 0 10px', fontFamily: JP, fontSize: 16, color: C.indigo, cursor: 'pointer', textAlign: 'left' }}>{sel.stage.canDoJp} 🔊</button>
          <div style={{ display: 'flex', gap: 8 }}>
            {checkLabel && sel.checkNode && (
              <Btn onClick={() => onCheck?.(sel.checkNode)} style={{ flex: 1, padding: '12px 8px' }}>{checkLabel}</Btn>
            )}
            <Btn variant={checkLabel ? 'ghost' : 'secondary'} onClick={() => onStage?.(sel)} style={{ flex: 1, padding: '12px 8px' }}>Zur Etappe →</Btn>
          </div>
        </div>
      </div>
    </div>
  )
}
