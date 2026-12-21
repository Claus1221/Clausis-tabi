import { useState, useLayoutEffect, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { C, JP } from '../theme.js'
import { KANJI_ORIGIN } from '../data/kanjiOrigin.js'
import { speak } from '../lib/speech.js'
import { lookupWord, wordSpeech } from '../lib/wordInfo.js'

// ─── Wortkarte ───────────────────────────────────────────────────────────────
// Nach der Auflösung lässt sich jedes Wort eines japanischen Satzes antippen: Über dem Wort
// erscheint eine kleine Karte mit Schreibung (mit Furigana), Lesung, Umschrift, Bedeutung,
// Aufbau, 🔊 und – wo vorhanden – der Herkunft der Kanji. Nochmal tippen, ✕, Esc oder ein
// Tipp daneben schließt sie. Daten: lib/wordInfo.js (lookupWord, segmentWords).
//
// WordLine: ein Satz als Wörter (segments aus lib/wordInfo.js: segmentWords/sentenceSegments).
// WordPopover: die Karte selbst, über dem angetippten Wort (passt sie oben nicht hin: darunter).
// Sie liegt per Portal über allem und rechnet ihre Lage aus dem Wort – so schneidet keine
// Karte, kein overflow und kein Rand sie ab.

const GAP = 10
const MARGIN = 8

// Teile [{ t, r? }] mit Lesung über den Kanji.
export function Ruby({ parts, rtColor = '#6B6660' }) {
  return parts.map((p, i) => (p.r
    ? <ruby key={i}>{p.t}<rt style={{ fontSize: '0.5em', color: rtColor, fontWeight: 400 }}>{p.r}</rt></ruby>
    : <span key={i}>{p.t}</span>))
}

// Wortstil wie bei den übrigen antippbaren Sätzen: gepunktet unterstrichen, angetippt rot hinterlegt.
export const tapStyle = on => ({
  cursor: 'pointer', borderRadius: 4, padding: '0 1px',
  borderBottom: `2px dotted ${on ? C.shu : `${C.indigo}66`}`,
  background: on ? `${C.shu}22` : 'transparent',
})

// Welches Wort einer Zeile gerade offen ist. resetKey: ändert sich der Satz (gleiche
// Komponente, neuer Text), geht die Karte zu – sonst zeigte sie das Wort an derselben Stelle
// des NEUEN Satzes. kb: per Tastatur geöffnet → der Fokus wandert in die Karte.
export function useWordCard(resetKey) {
  const [state, setActive] = useState(null)   // { i, el, kb, key }
  useEffect(() => { setActive(null) }, [resetKey])
  // Gehört der offene Index noch zum alten Satz, gilt er schon in diesem Render als zu –
  // der Effekt oben räumt erst danach auf.
  const active = state && state.key === resetKey ? state : null
  const bind = (i, label) => {
    const on = active?.i === i
    const open = (e, kb) => setActive(on ? null : { i, el: e.currentTarget, kb, key: resetKey })
    return {
      role: 'button', tabIndex: 0, 'aria-label': `${label} – Wortkarte`, 'aria-expanded': on,
      onClick: e => open(e, false),
      onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(e, true) } },
      style: tapStyle(on),
    }
  }
  return { active, bind, close: () => setActive(null) }
}

export function WordLine({ segments, size = 24, lineHeight, style, hint = false }) {
  const { active, bind, close } = useWordCard(segments.map(s => s.key || s.parts.map(p => p.t).join('')).join('|'))
  const furi = segments.some(s => s.parts.some(p => p.r))
  const seg = active && segments[active.i]
  const info = seg && lookupWord(seg.key)
  return (
    <div style={style}>
      <span data-testid="word-line" style={{ fontSize: size, fontFamily: JP, color: C.sumi, lineHeight: lineHeight || (furi ? 1.9 : 1.5) }}>
        {segments.map((s, i) => {
          const tappable = s.key && lookupWord(s.key)
          if (!tappable) return <span key={i} style={{ whiteSpace: 'pre-wrap' }}><Ruby parts={s.parts} /></span>
          return <span key={i} data-word={s.key} {...bind(i, s.key)}><Ruby parts={s.parts} /></span>
        })}
      </span>
      {hint && !active && <div style={{ fontSize: 11, color: C.textMuted, fontStyle: 'italic', marginTop: 4 }}>💡 Tippe ein Wort für die Wortkarte</div>}
      {info && <WordPopover info={info} parts={seg.parts} anchor={active.el} focus={active.kb} onClose={close} />}
    </div>
  )
}

// Es ist immer nur EINE Wortkarte offen – auch über mehrere Sätze hinweg (per Tastatur gibt
// es kein „Tipp daneben“, das die vorige schlösse).
let closeOpenCard = null

// info: lib/wordInfo.js: lookupWord (oder ein Lexikon-Token mit t/de/b). parts: so, wie das
// Wort im Satz steht (mit Furigana), für die große Anzeige. focus: per Tastatur geöffnet.
export function WordPopover({ info, parts, anchor, onClose, focus = false }) {
  const ref = useRef(null)
  const closeBtn = useRef(null)
  const [pos, setPos] = useState(null)   // { top, left, arrow, below, maxH, hidden }
  const latest = useRef(onClose)
  latest.current = onClose
  // Schließen per ✕/Esc: der Fokus geht ans Wort zurück, statt auf der Seite verloren zu gehen.
  const closeAndReturn = () => { if (ref.current?.contains(document.activeElement)) anchor?.focus?.(); latest.current() }

  useLayoutEffect(() => {
    const place = () => {
      const card = ref.current
      if (!card || !anchor || !anchor.isConnected) return
      const a = anchor.getBoundingClientRect()
      const w = card.offsetWidth, h = card.scrollHeight
      const vw = document.documentElement.clientWidth
      const vh = window.innerHeight
      // Ist das Wort aus dem Bild gescrollt, verschwindet die Karte mit.
      if (a.bottom < 0 || a.top > vh) { setPos(p => (p?.hidden ? p : { ...p, hidden: true })); return }
      const above = a.top - GAP - MARGIN, under = vh - a.bottom - GAP - MARGIN
      // Lieber darüber; passt sie dort nicht, darunter; passt sie nirgends ganz (niedriger
      // Bildschirm), auf die größere Seite – dann scrollt die Karte in sich, statt das Wort
      // zu verdecken.
      const below = h > above && (h <= under || under > above)
      const maxH = Math.max(80, below ? under : above)
      const hh = Math.min(h, maxH)
      const top = below ? a.bottom + GAP : a.top - GAP - hh
      const center = a.left + a.width / 2
      const left = Math.min(Math.max(MARGIN, center - w / 2), vw - w - MARGIN)
      setPos({ top, left, arrow: Math.min(Math.max(14, center - left), w - 14), below, maxH: h > maxH ? maxH : null })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place) }
  }, [anchor, info])

  useEffect(() => {
    const mine = () => latest.current()
    if (closeOpenCard) closeOpenCard()
    closeOpenCard = mine
    return () => { if (closeOpenCard === mine) closeOpenCard = null }
  }, [anchor, info]) // eslint-disable-line

  // Per Tastatur geöffnet: Fokus auf ✕ – erst, wenn die Karte sichtbar steht (eine
  // unsichtbare Karte nimmt keinen Fokus an).
  const focused = useRef(false)
  useEffect(() => {
    if (focus && pos && !pos.hidden && !focused.current) { focused.current = true; closeBtn.current?.focus() }
  }, [focus, pos])

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') closeAndReturn() }
    // Tipp daneben schließt; der Tipp aufs eigene Wort schaltet selbst (WordLine).
    const onDown = e => {
      if (ref.current?.contains(e.target) || anchor?.contains(e.target)) return
      latest.current()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown) }
  }, [anchor]) // eslint-disable-line

  // Tabbt man aus der Karte (und nicht zurück aufs Wort), geht sie zu.
  const onBlur = e => {
    const to = e.relatedTarget
    if (to && !ref.current?.contains(to) && !anchor?.contains(to)) latest.current()
  }

  const word = parts?.length ? parts : [{ t: info.t }]
  const written = word.map(p => p.t).join('')
  const kanji = [...new Set([...written])].filter(c => KANJI_ORIGIN[c])
  const reading = info.reading && info.reading !== written ? info.reading : null
  const hasRuby = word.some(p => p.r)

  const card = (
    <div ref={ref} role="dialog" aria-label={`Wortkarte ${info.t}`} data-testid="word-card" onBlur={onBlur}
      style={{
        maxHeight: pos?.maxH || undefined, overflowY: pos?.maxH ? 'auto' : undefined,
        position: 'fixed', top: pos?.top ?? 0, left: pos?.left ?? 0, zIndex: 1000,
        visibility: pos && !pos.hidden ? 'visible' : 'hidden',
        width: 'min(290px, calc(100vw - 16px))', boxSizing: 'border-box',
        background: '#fff', border: `1px solid ${C.indigo}33`, borderRadius: 12,
        boxShadow: '0 8px 24px rgba(33,31,27,0.18), 0 1px 3px rgba(33,31,27,0.12)',
        padding: '12px 14px', textAlign: 'left', fontFamily: 'inherit', color: C.sumi,
      }}>
      {/* Spitze zum Wort */}
      {pos && !pos.maxH && <span aria-hidden style={{
        position: 'absolute', left: pos.arrow - 7, [pos.below ? 'top' : 'bottom']: -7, width: 12, height: 12,
        background: '#fff', transform: 'rotate(45deg)',
        borderRight: pos.below ? 'none' : `1px solid ${C.indigo}33`, borderBottom: pos.below ? 'none' : `1px solid ${C.indigo}33`,
        borderLeft: pos.below ? `1px solid ${C.indigo}33` : 'none', borderTop: pos.below ? `1px solid ${C.indigo}33` : 'none',
      }} />}

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 26, fontFamily: JP, lineHeight: hasRuby ? 1.6 : 1.25, color: C.sumi, wordBreak: 'break-all' }}>
            <Ruby parts={word} />
          </div>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 1 }}>
            {reading && <span style={{ fontFamily: JP, color: C.indigo }}>{reading}</span>}
            {reading && info.romaji && ' · '}
            {info.romaji && <span style={{ fontStyle: 'italic' }}>{info.romaji}</span>}
          </div>
        </div>
        <button onClick={() => speak(wordSpeech(info))} aria-label="Wort anhören" title="Anhören"
          style={{ background: `${C.indigo}12`, border: `1px solid ${C.indigo}33`, borderRadius: 18, width: 34, height: 34, fontSize: 15, cursor: 'pointer', flexShrink: 0 }}>🔊</button>
        <button ref={closeBtn} onClick={closeAndReturn} aria-label="Wortkarte schließen" title="Schließen"
          style={{ background: 'none', border: 'none', fontSize: 16, lineHeight: 1, color: C.textMuted, cursor: 'pointer', padding: '4px 2px', flexShrink: 0 }}>✕</button>
      </div>

      <div style={{ fontSize: 16, fontWeight: 700, color: C.indigo, marginTop: 8, lineHeight: 1.35 }}>{info.de}</div>
      {info.b && <div style={{ fontSize: 12, color: C.textMuted, marginTop: 3, lineHeight: 1.45 }}><b style={{ fontWeight: 600 }}>Aufbau:</b> {info.b}</div>}

      {kanji.length > 0 && (
        <div style={{ marginTop: 9, paddingTop: 8, borderTop: `1px solid ${C.washiDark}` }}>
          {kanji.map(c => {
            const o = KANJI_ORIGIN[c]
            return (
              <div key={c} style={{ display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 12, lineHeight: 1.45, marginTop: 2 }}>
                <span style={{ fontFamily: JP, fontSize: 18, color: C.sumi }}>{c}</span>
                <span style={{ color: C.sumi }}><span style={{ color: C.matcha, fontWeight: 700 }}>{o.type}</span> – {o.note}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
  return typeof document === 'undefined' ? null : createPortal(card, document.body)
}
