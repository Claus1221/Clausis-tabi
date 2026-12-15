import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { C, JP } from '../../theme.js'
import { CHAPTER_BY_ID } from '../../data/chapters.js'
import { TALK_BY_ID } from '../../data/talks.js'
import { chapterStarsShown, chapterStarsFaded } from '../../lib/chapters.js'
import { talkGate } from '../../lib/talk.js'
import { sceneTorii, buildBackdrop, roadPath, STATE_PALETTE } from '../../lib/scene.jsx'
import { pathNodeMeta, stationStates, mapStates, layoutMap, goalStars, etappeProgress, collapsibleWorlds, formatStars, checkStageId, PLAYABLE_STATES } from '../../lib/path.js'
import { stageStamps, isStamped, checkNodeOf } from '../../lib/stageCheck.js'
import { Emoji, Stars, hasEmoji } from '../ui.jsx'

// ─── Reise-Karte (Spur) ──────────────────────────────────────────────────────
// Aus screens/reise.jsx gelöst (Stufe 9). Zeichnet die Zickzack-Spur mit Kulisse,
// Welt-Überschriften (mit Fortschritt x/y und Sterne-Schnitt), Stationen in drei
// Größen (lib/path.js: nodeSize/pathNodeMeta), Nebel über der fernen Zukunft und
// eingeklappten erledigten Welten. Overlays (Lektionen, Sheets, Wiedereinstieg)
// bleiben in reise.jsx – die Karte meldet nur, was angetippt wurde:
//   onStart(node)  Station direkt starten (current/open – auch der Etappen-Check)
//   onSheet(node)  Sheet öffnen (erledigte Station, Talk mit Hinweis, Ziel-Rückschau)
//   onTalk(talk)   freies Gespräch direkt starten (Szene gemeistert, KI-Key da)
// autoScroll: beim Einhängen einmal zur aktuellen Station scrollen (reise.jsx steuert,
// dass das nur beim ersten Öffnen der Reise und nicht nach einer Pause passiert).
// expanded / onToggleWorld: vom Lernenden aufgeklappte Welten (Pfad-Index der
// Überschrift); der Zustand lebt in reise.jsx, damit er Overlays übersteht, wird aber
// nicht gespeichert.
// scrollToWorld / onScrolledToWorld: Pfad-Index einer Überschrift, zu der die Karte einmal
// scrollt („Zur Etappe“ aus der Etappen-Übersicht).
// Stempel (lib/stageCheck.js: stageStamps): 印 in der Überschrift, wenn die Etappe gestempelt
// ist; wartet der Check, zeigt die eingeklappte Zeile „印 Stempel abholen“ als eigenen Knopf.

// Wie viele gesperrte Stationen nach der aktuellen noch ihren Titel zeigen.
const REVEAL_LOCKED = 3
const FOG = 'rgba(239,235,224,' // C.washi mit Transparenz

// Schriftgröße der Knotenfläche je Größe und Zeichenzahl.
const faceSize = (size, text) => {
  const len = [...String(text || '')].length
  if (size === 'milestone') return len > 1 ? 22 : 30
  if (size === 'mid') return len >= 4 ? 11 : len === 3 ? 13 : len === 2 ? 17 : 22
  return len > 1 ? 10 : 13
}

export function JourneyMap({ path, progress, aiReady = false, onStart, onSheet, onTalk, autoScroll = false, onAutoScrolled, expanded, onToggleWorld, settings, scrollToWorld = null, onScrolledToWorld }) {
  const currentRef = useRef(null)
  const [currentEl, setCurrentEl] = useState(null) // Element der current-Station (für „Zu meiner Station“)
  const [currentOff, setCurrentOff] = useState(false) // current-Station gerade außer Sicht
  const mapRef = useRef(null)
  const [mapW, setMapW] = useState(400) // gemessene Kartenbreite: Kulisse wird 1:1 gezeichnet
  // Stabiler Callback-Ref: merkt das current-Element für Auto-Scroll und Beobachter.
  const setCurrent = useCallback(el => { currentRef.current = el; setCurrentEl(el) }, [])

  // Beim Einhängen einmal zur aktuellen Station (nicht nach einer Pause, siehe reise.jsx).
  // Die Welt der aktuellen Station ist nie eingeklappt – das Ziel steht also im DOM.
  useEffect(() => {
    if (!autoScroll) return
    try { currentRef.current?.scrollIntoView({ block: 'center' }) } catch (e) { /* egal */ }
    onAutoScrolled?.()
  }, []) // eslint-disable-line

  // „Zur Etappe“: zur Überschrift scrollen (sie ist im selben Render aufgeklappt worden).
  useEffect(() => {
    if (scrollToWorld == null) return
    try { mapRef.current?.querySelector(`[data-world-start="${scrollToWorld}"]`)?.scrollIntoView({ block: 'start' }) } catch (e) { /* egal */ }
    onScrolledToWorld?.()
  }, [scrollToWorld]) // eslint-disable-line

  // Kartenbreite messen. Die Kulisse wird in genau dieser Breite gezeichnet statt einer
  // festen 400er-Fläche, die auf das Gerät gestreckt würde (Kreise → Ellipsen).
  useEffect(() => {
    const el = mapRef.current
    if (!el) return
    const measure = () => { const w = Math.round(el.clientWidth); if (w > 0) setMapW(w) }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // „Zu meiner Station“: beobachtet, ob die current-Station im sichtbaren Bereich liegt.
  // root = Viewport (null): der Beobachter rechnet das Abschneiden durch den scrollenden
  // Container von TabiApp mit ein. Die Ränder ziehen den klebenden Heute-Kopf (oben) und
  // die TabBar (unten) ab. Ohne IntersectionObserver (Tests, alte Browser) kein Knopf.
  useEffect(() => {
    if (!currentEl || typeof IntersectionObserver === 'undefined') { setCurrentOff(false); return }
    const io = new IntersectionObserver(([e]) => setCurrentOff(!e.isIntersecting), { rootMargin: '-72px 0px -84px 0px' })
    io.observe(currentEl)
    return () => io.disconnect()
  }, [currentEl])

  // ─ Zustände, Einklappen, Geometrie (reine Funktionen aus lib/path.js) ─
  // Gemerkt je Pfad/Fortschritt/Aufgeklapptem: Die Karte rendert auch bei jedem
  // Sheet-Wechsel in reise.jsx und bei jedem currentOff-Wechsel beim Scrollen neu.
  const map = useMemo(() => {
    const starsOf = id => chapterStarsShown(CHAPTER_BY_ID[id], progress)
    const states = stationStates(path, progress)
    const collapsible = collapsibleWorlds(path, states, progress)
    const collapsed = new Set([...collapsible].filter(i => !expanded?.has(i)))
    // Talk-Knoten zeichnen sich gesperrt, solange ihre Szene noch nicht erreicht ist.
    const shown = mapStates(path, states)
    const geo = layoutMap(path, shown, { collapsed, fog: REVEAL_LOCKED })
    // Fortschritt je Welt (Pflicht-Stationen wie requiredTally), Stempel und offene freie
    // Gespräche (für die eingeklappte Zeile: „🗣 2 frei“).
    const etappen = etappeProgress(path, progress, starsOf)
    const stamps = stageStamps(progress, settings, { path })
    const byStart = Object.fromEntries(etappen.map((e, j) => {
      const end = j + 1 < etappen.length ? etappen[j + 1].start : path.length
      let optOpen = 0
      for (let i = e.start + 1; i < end; i++) if (path[i].type === 'talk' && states[i] === 'open') optOpen++
      return [e.start, { ...e, optOpen, stamp: stamps[e.etappe || e.world], checkNode: checkNodeOf(e.etappe, path) }]
    }))
    // Sterne für Ziel-Knoten (z. B. Gipfel): gerundeter Schnitt der Kapitel-Sterne im
    // Pfad-Abschnitt bis zu diesem Ziel – spiegelt, wie gut die Reise bis dahin sitzt.
    const goalStarsById = goalStars(path, starsOf)
    const starsById = {}
    const fadedIds = new Set(geo.laid.filter(n => n.node.type === 'chapter' && n.state === 'done' && chapterStarsFaded(CHAPTER_BY_ID[n.node.id], progress)).map(n => n.node.id))
    for (const n of geo.laid) if (n.node.type === 'chapter' && n.state === 'done') starsById[n.node.id] = starsOf(n.node.id)
    const metaByIdx = Object.fromEntries(geo.laid.map(n => [n.idx, pathNodeMeta(n.node)]))
    return { ...geo, collapsible, byStart, goalStarsById, starsById, fadedIds, metaByIdx, stamps }
  }, [path, progress, expanded, settings])
  const { laid, headers, bands, trackH, collapsible, byStart, goalStarsById, starsById, fadedIds, metaByIdx, stamps } = map
  const road = roadPath(laid.map(n => [n.x, n.y]))
  const goal = laid.find(n => n.node.type === 'goal')
  const current = laid.find(n => n.state === 'current')   // nächste offene Station
  const firstFog = laid.find(n => n.fogged)
  const fogTop = firstFog ? firstFog.y - firstFog.R - 36 : null

  // Kulisse je Welt-Band: das `theme` steht direkt am Welt-Eintrag in data/path.js.
  // Die Bänder kommen aus layoutMap und folgen so auch eingeklappten Welten.
  const backdrop = useMemo(() => buildBackdrop(bands.map((b, i) => ({
    ...b,
    top: i === 0 ? 0 : b.top,
    bottom: i === bands.length - 1 ? trackH : b.bottom,
  })), mapW), [bands, trackH, mapW])

  const toCurrent = () => {
    try { currentRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }) } catch (e) { /* egal */ }
  }

  const tap = (n) => {
    const isGoal = n.node.type === 'goal'
    if (isGoal) { onSheet?.(n.node); return } // Rückschau bzw. „was noch fehlt“
    if (!PLAYABLE_STATES.has(n.state)) return
    // Erledigte Stationen öffnen immer das StationSheet (Stand · Kurz üben · Nochmal
    // erleben); alles andere Spielbare startet direkt.
    if (n.state === 'done') { onSheet?.(n.node); return }
    // Talk-Knoten: direkt ins Gespräch, wenn die Szene gemeistert und ein Key da ist –
    // sonst erklärt das Sheet, was noch fehlt.
    if (n.node.type === 'talk') {
      const t = TALK_BY_ID[n.node.id]
      if (t && aiReady && talkGate(t, progress).open) onTalk?.(t)
      else onSheet?.(n.node)
      return
    }
    onStart?.(n.node)
  }

  const pill = { display: 'inline-block', background: '#fff', border: `1px solid ${C.washiDark}`, borderRadius: 16, padding: '4px 14px', maxWidth: 300, boxSizing: 'border-box' }
  // 印 der gestempelten Etappe (verblasst, wenn sie aufgefrischt werden sollte).
  const seal = e => isStamped(e?.stamp) && (
    <span data-stamp={e.stamp} title={e.stamp === 'faded' ? 'Stempel verblasst – auffrischen' : 'gestempelt'}
      style={{ display: 'inline-block', fontFamily: JP, fontSize: 10, lineHeight: '15px', width: 15, textAlign: 'center', borderRadius: 4, background: C.shu, color: '#fff', marginRight: 6, opacity: e.stamp === 'faded' ? 0.45 : 1 }}>印</span>
  )
  const tally = e => e && e.total > 0 ? `${e.done}/${e.total}` : ''

  return (<>
    <div ref={mapRef} data-testid="journey-map" style={{ position: 'relative', width: '100%', height: trackH, overflow: 'hidden' }}>
      {/* Durchgängige Kulisse, 1:1 zur Spur (kein Versatz, keine Streckung; bis zur
          ersten Messung schneidet 'slice' zu statt zu verzerren) */}
      <div aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: trackH, zIndex: 0 }}>
        <svg width="100%" height={trackH} viewBox={`0 0 ${mapW} ${trackH}`} preserveAspectRatio="xMidYMin slice" style={{ display: 'block' }}>
          {backdrop}
        </svg>
      </div>

      {/* zentrierte Spur mit Weg + Stationen */}
      <div style={{ position: 'relative', zIndex: 1, width: 320, margin: '0 auto', height: trackH }}>
        <svg width="320" height={trackH} viewBox={`0 0 320 ${trackH}`} style={{ position: 'absolute', left: 0, top: 0, zIndex: 0 }} aria-hidden="true">
          {laid[0] && sceneTorii(258, laid[0].y - 30, 0.72, 'torii')}
          <path d={road} fill="none" stroke="#D7CEB6" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
          <path d={road} fill="none" stroke="#EFEBE0" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
          <path d={road} fill="none" stroke="#C2B894" strokeWidth="2" strokeDasharray="1 9" strokeLinecap="round" />
        </svg>

        {/* Nebel ab dem 4. gesperrten Knoten: über der Spur, aber ohne Klicks abzufangen
            (pointerEvents none) und UNTER allen spielbaren Stationen (zIndex). */}
        {fogTop != null && (
          <div aria-hidden="true" data-testid="map-fog" style={{
            position: 'absolute', top: fogTop, bottom: 0, left: '50%', width: '100vw', maxWidth: 480, transform: 'translateX(-50%)',
            background: `linear-gradient(to bottom, ${FOG}0) 0, ${FOG}0.78) 120px, ${FOG}0.86) 100%)`,
            pointerEvents: 'none', zIndex: 2,
          }} />
        )}

        {/* Fuji hinter dem Gipfel: in der Spur-Ebene NACH dem Nebel (gleicher zIndex) –
            das Ziel liegt nie im Nebel, auch seine Silhouette nicht; Stationen (3) davor. */}
        {goal && (
          <svg width="180" height="120" viewBox="0 0 180 120" style={{ position: 'absolute', left: '50%', top: goal.y - 96, transform: 'translateX(-50%)', opacity: 0.95, zIndex: 2, pointerEvents: 'none' }} aria-hidden="true">
            <polygon points="40,110 90,18 140,110" fill="#B7C4D0" />
            <polygon points="72,46 90,18 108,46 98,52 90,44 82,52" fill="#F4F2EC" />
          </svg>
        )}

        {/* Welten-Überschriften: Fortschritt x/y (Pflicht-Stationen) und Sterne-Schnitt;
            erledigte Welten als kompakte Zeile zum Aufklappen. */}
        {headers.map(h => {
          const e = byStart[h.start]
          const starTxt = e?.stars != null ? `⭐ ${formatStars(e.stars)}` : ''
          if (h.collapsed) {
            const ready = e?.stamp === 'ready' && e.checkNode
            return (
              <div key={h.start} data-world-start={h.start} style={{ position: 'absolute', left: 0, right: 0, top: h.y + 4, textAlign: 'center', zIndex: 3, scrollMarginTop: 72 }}>
                <button type="button" data-world-collapsed={h.start} onClick={() => onToggleWorld?.(h.start)} aria-expanded="false" className="tabi-press"
                  style={{ ...pill, width: 300, padding: '6px 14px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', display: 'block', margin: '0 auto', background: 'rgba(255,255,255,0.94)' }}>
                  <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingRight: ready ? 130 : 0 }}>
                    {seal(e)}
                    <span style={{ fontFamily: JP, fontSize: 14, color: C.indigo, marginRight: 6 }}>{h.world}</span>
                    <span style={{ fontSize: 11, color: C.textMuted }}>{h.sub}</span>
                  </span>
                  <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, marginTop: 2 }}>
                    <span style={{ color: C.matcha, fontWeight: 700 }}>
                      ✓ {tally(e)}{starTxt && <span style={{ color: C.sumi, fontWeight: 600 }}> · {starTxt}</span>}
                      {e?.optOpen > 0 && (
                        <span title={`${e.optOpen} freie ${e.optOpen === 1 ? 'Gespräch' : 'Gespräche'} (optional) offen`} style={{ color: C.textMuted, fontWeight: 600 }}> · 🗣 {e.optOpen} frei</span>
                      )}
                    </span>
                    <span style={{ color: C.indigo, fontWeight: 700 }}>aufklappen ▾</span>
                  </span>
                </button>
                {/* eigener Knopf NEBEN dem Aufklappen (nie Knopf im Knopf) */}
                {ready && (
                  <button type="button" data-stamp-ready={h.start} onClick={() => onStart?.(e.checkNode)} className="tabi-press"
                    style={{ position: 'absolute', top: -5, right: 14, minHeight: 32, padding: '4px 10px', borderRadius: 999, border: '2px solid #C9A040', background: '#FFF8E6', color: '#7A5A14', fontSize: 11, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                    印 Stempel abholen
                  </button>
                )}
              </div>
            )
          }
          const canFold = collapsible.has(h.start) // aufgeklappt, ließe sich wieder einklappen
          // Überschriften im Nebel bleiben lesbar (Orientierung: was kommt), nur blasser.
          const inFog = fogTop != null && h.y > fogTop
          return (
            <div key={h.start} data-world-start={h.start} style={{ position: 'absolute', left: 0, right: 0, top: h.y, textAlign: 'center', zIndex: 3, opacity: inFog ? 0.7 : 1, scrollMarginTop: 72 }}>
              <span style={pill}>
                {/* eine Zeile (lange Untertitel mit …), damit die Kopfzeile in HEADER_H passt */}
                <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {seal(e)}
                  <span style={{ fontFamily: JP, fontSize: 14, color: C.indigo, marginRight: 6 }}>{h.world}</span>
                  <span style={{ fontSize: 11, color: C.textMuted }}>{h.sub}</span>
                </span>
                {e && e.total > 0 && (
                  <span data-world-progress={h.start} style={{ display: 'block', fontSize: 11, color: e.done === e.total ? C.matcha : C.sumi, fontWeight: 700, marginTop: 1 }}>
                    {tally(e)}{starTxt && ` · ${starTxt}`}
                    {canFold && (
                      <button type="button" onClick={() => onToggleWorld?.(h.start)} aria-expanded="true"
                        style={{ marginLeft: 8, background: 'none', border: 'none', padding: 0, color: C.indigo, fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                        einklappen ▴
                      </button>
                    )}
                  </span>
                )}
              </span>
            </div>
          )
        })}

        {/* Stationen */}
        {laid.map(n => {
          const meta = metaByIdx[n.idx]
          const [bg, edge] = STATE_PALETTE[n.state] || STATE_PALETTE.locked
          const locked = !PLAYABLE_STATES.has(n.state)
          const catchUp = n.state === 'open' // nachholbar oder optional, sperrt nichts
          const isGoal = n.node.type === 'goal'
          // Freies Gespräch: klein, gestrichelt, „optional“ – sperrt nie etwas.
          const isTalk = n.node.type === 'talk'
          // Etappen-Check: eckiges Siegel statt Kreis. Ist die Etappe schon gestempelt (vor
          // Einführung der Checks fertig), ist er „freiwillig“ und gestrichelt – außer der
          // Stempel ist verblasst: dann frischt der Check ihn auf.
          const isCheck = n.node.type === 'check'
          const checkVoluntary = isCheck && isStamped(stamps[checkStageId(n.node)])
          const fogged = n.fogged
          const Rr = n.R
          const doneChapter = n.node.type === 'chapter' && n.state === 'done'
          const goalDone = isGoal && n.state === 'done'
          const stars = doneChapter ? (starsById[n.node.id] || 0) : goalDone ? (goalStarsById[n.node.id] || 0) : 0
          const showEmoji = n.size === 'milestone' && hasEmoji(meta.emoji)
          const faceColor = locked ? C.textMuted : catchUp ? C.sumi : '#fff'
          const tappable = isGoal || !locked
          return (
            <div key={n.idx} ref={n.state === 'current' ? setCurrent : null} data-node={n.node.id} data-size={n.size}
              style={{ position: 'absolute', left: n.x, top: n.y - Rr, transform: 'translateX(-50%)', width: 140, textAlign: 'center', zIndex: fogged ? 1 : 3 }}>
              <button type="button" onClick={() => tap(n)} disabled={!tappable} aria-label={fogged ? 'Gesperrte Station' : meta.label}
                style={{
                  position: 'relative', width: 2 * Rr, height: 2 * Rr, borderRadius: isCheck && !fogged ? 12 : '50%',
                  background: isCheck && n.state === 'done' ? C.shu : bg,
                  border: `${n.size === 'small' ? 2 : 3}px ${(isTalk || checkVoluntary) && n.state !== 'done' ? 'dashed' : 'solid'} ${isCheck && n.state === 'done' ? '#B23A2B' : edge}`,
                  cursor: tappable ? 'pointer' : 'default',
                  boxShadow: n.state === 'current' ? `0 0 0 6px ${C.shu}28` : 'none',
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0,
                }}>
                {!fogged && (showEmoji ? (
                  <Emoji name={meta.emoji} size={Math.round(Rr * 1.1)} style={locked ? { filter: 'grayscale(1)', opacity: 0.5 } : undefined} />
                ) : (
                  <span style={{ fontFamily: JP, fontSize: faceSize(n.size, meta.face), color: faceColor, lineHeight: 1, opacity: locked ? 0.7 : 1 }}>
                    {meta.face}
                  </span>
                ))}
                {n.state === 'done' && (
                  <span style={{ position: 'absolute', top: -4, right: -4, width: n.size === 'small' ? 14 : 20, height: n.size === 'small' ? 14 : 20, borderRadius: '50%', background: '#E8B84B', color: '#7A5A14', fontSize: n.size === 'small' ? 9 : 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✓</span>
                )}
              </button>
              {!fogged && (
                <div style={{ marginTop: 3 }}>
                  <span data-node-label style={{
                    display: '-webkit-box', WebkitLineClamp: n.size === 'small' ? 1 : 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                    margin: '0 auto', width: 'fit-content', maxWidth: 130, boxSizing: 'border-box', wordBreak: 'break-word',
                    background: 'rgba(239,235,224,0.85)', borderRadius: 8, padding: '1px 6px',
                    fontSize: n.size === 'small' ? 10 : 11, lineHeight: 1.3, color: locked && !isGoal ? C.textMuted : C.sumi,
                    fontWeight: n.size === 'milestone' ? 600 : 400,
                  }}>
                    {locked && !isGoal && <span aria-hidden="true" style={{ fontSize: 9, marginRight: 2 }}>🔒</span>}
                    {meta.shortLabel}
                  </span>
                </div>
              )}
              {(doneChapter || goalDone) && (
                <div style={{ marginTop: 3 }}>
                  <span style={{ display: 'inline-block', background: 'rgba(239,235,224,0.85)', borderRadius: 8, padding: '1px 5px' }}>
                    <Stars count={stars} size={11} faded={doneChapter && fadedIds.has(n.node.id)} />
                  </span>
                </div>
              )}
              {catchUp && (
                <div style={{ marginTop: 2 }}>
                  {isTalk ? (
                    <span data-talk-node={n.node.id} style={{ background: 'rgba(239,235,224,0.85)', color: C.textMuted, border: `1px dashed ${C.textMuted}`, fontSize: 9, fontWeight: 700, padding: '1px 8px', borderRadius: 10 }}>
                      OPTIONAL
                    </span>
                  ) : checkVoluntary ? (
                    <span style={{ background: 'rgba(239,235,224,0.85)', color: C.textMuted, border: `1px dashed ${C.textMuted}`, fontSize: 9, fontWeight: 700, padding: '1px 8px', borderRadius: 10 }}>
                      {stamps[checkStageId(n.node)] === 'faded' ? 'STEMPEL AUFFRISCHEN' : 'FREIWILLIG'}
                    </span>
                  ) : (
                    <span style={{ background: '#C9A040', color: '#fff', fontSize: 9, fontWeight: 700, padding: '2px 9px', borderRadius: 10 }}>
                      {isCheck ? 'STEMPEL ABHOLEN' : 'NEU'}
                    </span>
                  )}
                </div>
              )}
              {n.state === 'current' && (
                <div style={{ marginTop: 2 }}>
                  <span style={{ background: C.shu, color: '#fff', fontSize: 9, fontWeight: 700, padding: '2px 9px', borderRadius: 10 }}>
                    START
                  </span>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>

    {/* „Zu meiner Station“: schwebt über der TabBar, mittig in der 480er-App-Spalte,
        nur solange die current-Station außer Sicht ist (IntersectionObserver oben). */}
    {current && currentOff && (
      <div style={{
        position: 'fixed', left: 0, right: 0, bottom: 'calc(76px + env(safe-area-inset-bottom))', zIndex: 40,
        display: 'flex', justifyContent: 'center', pointerEvents: 'none',
      }}>
        <button onClick={toCurrent} className="tabi-press" style={{
          pointerEvents: 'auto', minHeight: 40, padding: '8px 16px', borderRadius: 999,
          background: C.indigo, color: '#fff', border: 'none', fontFamily: 'inherit',
          fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
          boxShadow: '0 2px 5px rgba(30,67,104,0.26), 0 8px 18px -10px rgba(30,67,104,0.45)',
        }}>📍 Zu meiner Station</button>
      </div>
    )}
  </>)
}
