import { C } from '../../theme.js'

// ─── Heute-Kopf der Reise (Logik: lib/today.js: nextAction) ──────────────────
// Ein einzeiliger, fixierter Kopf mit genau EINER Aktion und einem kleinen
// Zweitknopf daneben – nie eine Sperre. Klebt (position: sticky) oben im
// scrollenden Bereich von TabiApp, eigener z-index über der Karte, opaker Grund.
// Keine Fällig-Gesamtzahl: Karten stehen nur im Wiederholen-Label.

// Primär-Aktionen ohne Ziel: nur ein ruhiger Hinweis statt eines Knopfs.
const QUIET = new Set(['rest', 'comeback'])

export function TodayBar({ action, onPrimary, onSecondary }) {
  if (!action) return null
  const { primary, secondary } = action
  const quiet = QUIET.has(primary.action)
  return (
    <div data-testid="today-bar" style={{
      position: 'sticky', top: 0, zIndex: 20,
      background: C.washi, borderBottom: `1px solid ${C.washiDark}`,
      boxShadow: '0 8px 16px -14px rgba(33,31,27,0.45)',
      padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8,
    }}>
      {quiet ? (
        <div title={primary.sub || undefined} style={{
          flex: 1, minWidth: 0, padding: '10px 4px', fontSize: 15, fontWeight: 700,
          color: primary.action === 'rest' ? C.matcha : C.indigo, lineHeight: 1.25,
        }}>{primary.label}</div>
      ) : (
        <button onClick={() => onPrimary?.(primary)} title={primary.sub || undefined} className="tabi-press" style={{
          flex: 1, minWidth: 0, minHeight: 44, padding: '10px 14px', border: 'none', borderRadius: 10,
          background: C.shu, color: '#fff', fontSize: 15, fontWeight: 700, fontFamily: 'inherit',
          textAlign: 'left', lineHeight: 1.25, cursor: 'pointer', overflowWrap: 'anywhere',
          boxShadow: '0 2px 5px rgba(218,74,56,0.30), 0 8px 18px -10px rgba(218,74,56,0.5)',
        }}>{primary.label} →</button>
      )}
      {secondary && (
        <button onClick={() => onSecondary?.(secondary)} style={{
          flexShrink: 1, maxWidth: '42%', minHeight: 36, padding: '6px 10px',
          background: '#fff', border: `1px solid ${C.washiDark}`, borderRadius: 999,
          fontSize: 12, fontWeight: 600, color: C.indigo, fontFamily: 'inherit', cursor: 'pointer',
          lineHeight: 1.2, textAlign: 'center', overflowWrap: 'anywhere',
        }}>{secondary.label} →</button>
      )}
    </div>
  )
}

// Kompakte Zeile unter dem Kopf (scrollt mit): Geschichte, Etappen-Übersicht und erledigte
// Stationen.
// Die aktiven Tage dieser Woche (Streak-Ersatz) stehen nur in Mein Japanisch → Statistik.
export function TodayInfo({ doneCount, total, onStory, onOverview }) {
  const pct = total ? Math.round(doneCount / total * 100) : 0
  const chip = {
    display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32,
    background: '#fff', border: `1px solid ${C.washiDark}`, borderRadius: 999,
    padding: '4px 12px', fontSize: 12, fontWeight: 600, color: C.indigo, fontFamily: 'inherit', cursor: 'pointer',
  }
  return (
    <div style={{ padding: '8px 12px 10px', position: 'relative', zIndex: 1 }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 12px', fontSize: 12, color: C.textMuted }}>
        <button onClick={onStory} style={chip}>📖 Deine Geschichte</button>
        {onOverview && <button onClick={onOverview} style={chip}>🗺 Übersicht</button>}
        <span>{doneCount} / {total} Stationen erledigt</span>
      </div>
      <div aria-hidden="true" style={{ height: 3, background: C.washiDark, borderRadius: 2, overflow: 'hidden', marginTop: 8 }}>
        <div style={{ height: '100%', width: `${pct}%`, background: C.matcha, borderRadius: 2 }} />
      </div>
    </div>
  )
}
