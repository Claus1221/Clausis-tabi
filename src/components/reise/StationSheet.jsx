import { C, JP } from '../../theme.js'
import { CHAPTER_BY_ID } from '../../data/chapters.js'
import { TALK_BY_ID } from '../../data/talks.js'
import { talkGate } from '../../lib/talk.js'
import { STAGE_BY_ID } from '../../data/stages.js'
import { pathNodeMeta, checkStageId } from '../../lib/path.js'
import { chapterStarsShown, chapterStarsFaded, newChapterWords } from '../../lib/chapters.js'
import { stageStamp } from '../../lib/stageCheck.js'
import { stationCardSummary } from '../../lib/today.js'
import { localDate } from '../../useProgress.js'
import { cardCount } from '../../lib/reviewPlan.js'
import { Btn, Stars } from '../ui.jsx'

// ─── Sheet für erledigte Stationen: Stand · Kurz üben · Nochmal erleben ──────
// EIN Bottom-Sheet für jede erledigte Station der Reise (früher: Kapitel → eigenes
// Sheet, alles andere startete sofort neu). Kapitel zeigen Sterne und den
// „neue Wörter“-Hinweis; andere Stationen „erledigt ✓“ und – wo sie Karteikarten
// haben (lib/today.js: stationCardSummary) – deren Stand. „Kurz üben“ gibt es nur
// mit Karten; die Übung selbst (reise.jsx: CardPractice) bewegt den Plan nur mit
// FÄLLIGEN Karten. „Nochmal erleben“ startet die Station ohne neuen Abschluss-Bonus.
//
// Talk-Knoten (freies Gespräch, optional) nutzen dasselbe Sheet: erledigt → „Nochmal
// frei sprechen“; noch nicht spielbar → der Grund (Szene erst meistern bzw. eigener
// API-Key fehlt) statt eines Knopfs. aiReady: eigener KI-Key hinterlegt.

const STAR_HINT = [
  '', // 0 kommt hier nicht vor
  'Kapitel abgeschlossen. Übe die Vokabeln, um mehr Sterne zu sammeln.',
  'Du kennst die Wörter schon ein wenig. Weiter so!',
  'Solide Kenntnisse – die Hälfte ist geschafft.',
  'Fast gemeistert! Noch ein wenig Übung.',
  'Gemeistert! Du beherrschst die Vokabeln dieses Kapitels. ⛩',
]

const FADED_HINT = 'Verblasst: Viele Wörter dieses Kapitels hast du lange nicht wiederholt. Dein Bestwert bleibt, und mit den nächsten Wiederholungen leuchten die Sterne wieder.'

// Etappen-Check: bestanden → Stempel, bestes Ergebnis, „Check wiederholen“.

// `now` nur für Tests (Fälligkeit der Karten).
export function StationSheet({ node, progress, now, aiReady = false, onReplay, onPractice, onClose }) {
  const meta = pathNodeMeta(node)
  if (node.type === 'talk') return <TalkSheet node={node} meta={meta} progress={progress} aiReady={aiReady} onReplay={onReplay} onClose={onClose} />
  if (node.type === 'check') return <CheckSheet node={node} meta={meta} progress={progress} onReplay={onReplay} onClose={onClose} />
  const chapter = node.type === 'chapter' ? CHAPTER_BY_ID[node.id] : null
  const stars = chapter ? chapterStarsShown(chapter, progress) : 0
  const faded = chapter ? chapterStarsFaded(chapter, progress, now && localDate(now)) : false
  const newWordsCount = chapter ? newChapterWords(chapter, progress).length : 0
  const cards = chapter ? null : stationCardSummary(node, progress, now ? { now } : undefined)
  const canPractice = !!chapter || cards.total > 0

  return (
    <SheetFrame label={meta.label} onClose={onClose}>
      <SheetHead meta={meta} />

      {chapter ? (<>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <Stars count={stars} size={26} gap={3} faded={faded} />
          <span style={{ fontSize: 13, color: C.textMuted, fontWeight: 600 }}>{stars} / 5</span>
        </div>
        <p style={{ fontSize: 13, color: C.sumi, lineHeight: 1.6, margin: '0 0 18px' }}>{faded ? FADED_HINT : STAR_HINT[stars] || STAR_HINT[1]}</p>
        {newWordsCount > 0 && (
          <p style={{ fontSize: 13, color: C.indigo, background: `${C.indigo}12`, border: `1px solid ${C.indigo}30`, borderRadius: 8, padding: '8px 10px', margin: '-8px 0 16px' }}>
            🆕 {newWordsCount} {newWordsCount === 1 ? 'neues Wort wartet' : 'neue Wörter warten'} – kamen später zu diesem Kapitel dazu.
          </p>
        )}
      </>) : (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.matcha, marginBottom: 4 }}>erledigt ✓</div>
          {cards.total > 0 && (
            <p style={{ fontSize: 13, color: C.sumi, lineHeight: 1.6, margin: 0 }}>
              {cardCount(cards.total)} · {cards.firm} gefestigt · {cards.due > 0 ? `${cards.due} fällig` : 'nichts fällig'}
            </p>
          )}
        </div>
      )}

      {canPractice && (
        <Btn onClick={onPractice} style={{ width: '100%', marginBottom: 10 }}>
          {newWordsCount > 0 ? `🆕 ${newWordsCount === 1 ? 'Neues Wort' : 'Neue Wörter'} entdecken` : '🎯 Kurz üben'}
        </Btn>
      )}
      <Btn variant="secondary" onClick={onReplay} style={{ width: '100%' }}>
        {chapter ? '📖 Nochmal erleben' : '↻ Nochmal erleben'}
      </Btn>
    </SheetFrame>
  )
}

// Rahmen und Kopf des Bottom-Sheets (für alle Stationsarten gleich).
export function SheetFrame({ label, onClose, children }) {
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(33,31,27,0.45)', zIndex: 100, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div role="dialog" aria-label={label} onClick={e => e.stopPropagation()} style={{ background: C.washi, width: '100%', maxWidth: 480, borderRadius: '18px 18px 0 0', padding: '20px 20px 24px', boxShadow: '0 -8px 30px -12px rgba(33,31,27,0.4)' }}>
        {children}
      </div>
    </div>
  )
}
export function SheetHead({ meta }) {
  return (<>
    <div style={{ width: 38, height: 4, borderRadius: 2, background: C.washiDark, margin: '0 auto 16px' }} />
    <div style={{ fontSize: 11, color: C.shu, fontWeight: 700, letterSpacing: 1, marginBottom: 4 }}>{meta.kind.toUpperCase()}</div>
    <h3 style={{ fontSize: 18, fontFamily: JP, color: C.indigo, margin: '0 0 12px' }}>{meta.label}</h3>
  </>)
}

// Bestandener Etappen-Check.
function CheckSheet({ node, meta, progress, onReplay, onClose }) {
  const stage = STAGE_BY_ID[checkStageId(node)]
  const best = progress?.checks?.[checkStageId(node)]?.best
  const faded = stageStamp(checkStageId(node), progress) === 'faded'
  return (
    <SheetFrame label={meta.label} onClose={onClose}>
      <SheetHead meta={meta} />
      <div style={{ marginBottom: 18 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: C.shu, marginBottom: 4 }}>印 {faded ? 'Stempel verblasst' : 'gestempelt'}{best != null && ` · bestes Ergebnis ${best} %`}</div>
        {stage && <p style={{ fontSize: 14, color: C.sumi, lineHeight: 1.6, margin: 0 }}>{stage.canDo}</p>}
        {faded && <p style={{ fontSize: 13, color: C.textMuted, lineHeight: 1.6, margin: '6px 0 0' }}>Ein bestandener Check macht ihn wieder frisch.</p>}
      </div>
      <Btn variant="secondary" onClick={onReplay} style={{ width: '100%' }}>{faded ? '印 Stempel auffrischen' : '↻ Check wiederholen'}</Btn>
    </SheetFrame>
  )
}

// Freies Gespräch auf der Reise: optional, ohne Karteikarten.
function TalkSheet({ node, meta, progress, aiReady, onReplay, onClose }) {
  const talk = TALK_BY_ID[node.id]
  const done = (progress?.completedTalks || []).includes(node.id)
  const gate = talkGate(talk, progress)
  const reason = !gate.open ? gate.reason
    : !aiReady ? '🔑 Frei sprechen braucht einen eigenen API-Key (Einstellungen → Gespräch & KI).'
    : null
  return (
    <SheetFrame label={meta.label} onClose={onClose}>
      <SheetHead meta={meta} />
      <div style={{ marginBottom: 18 }}>
        {done
          ? <div style={{ fontSize: 14, fontWeight: 700, color: C.matcha, marginBottom: 4 }}>erledigt ✓</div>
          : <div style={{ fontSize: 12, fontWeight: 700, color: C.textMuted, letterSpacing: 0.5, marginBottom: 4 }}>OPTIONAL · blockiert nichts</div>}
        {talk && <p style={{ fontSize: 13, color: C.sumi, lineHeight: 1.6, margin: 0 }}>🎯 {talk.goalDe}</p>}
        {reason && (
          <p data-testid="talk-reason" style={{ fontSize: 13, color: C.sumi, background: `${C.shu}0E`, border: `1px solid ${C.shu}33`, borderRadius: 8, padding: '8px 10px', margin: '12px 0 0', lineHeight: 1.5 }}>{reason}</p>
        )}
      </div>
      {reason ? (
        <Btn variant="ghost" onClick={onClose} style={{ width: '100%' }}>Verstanden</Btn>
      ) : (
        <Btn variant="secondary" onClick={onReplay} style={{ width: '100%' }}>
          {done ? '🗣 Nochmal frei sprechen' : '🗣 Frei sprechen'}
        </Btn>
      )}
    </SheetFrame>
  )
}
