import { useState, useEffect, useContext } from 'react'
import { C, JP } from '../../theme.js'
import { ProgressCtx } from '../../state/ProgressContext.js'
import { STAGE_BY_ID } from '../../data/stages.js'
import { speak } from '../../lib/speech.js'
import { SPEECH_INPUT_SUPPORTED } from '../../lib/listen.js'
import { feedbackColor } from '../../lib/srs.js'
import { XP_PER_CHECK } from '../../lib/xp.js'
import { stageCheckDeck, stageCheckPassed, checkNeeded, stageStamp, isStamped, isEarlyStamp, EARLY_STAMP_NOTE } from '../../lib/stageCheck.js'
import { sentenceById, sentenceInfo, sentenceSay } from '../../lib/sentences.js'
import { renderFuri } from '../../lib/furigana.jsx'
import { SentenceCard } from '../SentenceCard.jsx'
import { JourneyNext } from '../JourneyNext.jsx'
import { Btn, Card } from '../ui.jsx'
import { Stamp } from './Stamp.jsx'

// ─── Etappen-Check: der Stempel am Ende einer Etappe ─────────────────────────
// 8–10 Aufgaben aus der Etappe (lib/stageCheck.js: stageCheckDeck), jede mit EINEM Versuch:
// Satzkarten im Prüf-Modus (SentenceCard check) und – wo die Etappe zu wenige Sätze hat –
// Wort-Hörfragen. Ab 70 % gibt es den Stempel. Gespeichert wird erst am Ende (useProgress:
// saveCheck); Abbrechen mit ✕ speichert nichts. Der Check bewegt NIE den Wiederholungsplan
// und gibt keine XP je Aufgabe, nur einmalig XP_PER_CHECK beim ersten Bestehen.
//   onPractice(keys)  „Falsche Sätze üben“ – die gewöhnliche Karten-Übung (reise.jsx), die am
//                     Ende zurück zum Check führt
//   speechSupported   nur für Tests

// Wort hören → Bedeutung (Bild + Deutsch) wählen.
export function WordHearTask({ task, onDone }) {
  const [picked, setPicked] = useState(null)
  const { word, options } = task
  useEffect(() => { speak(word.kana) }, []) // eslint-disable-line
  const answered = picked != null
  const right = picked === word.kana
  return (
    <div data-testid="check-word">
      <div style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, letterSpacing: 0.3, marginBottom: 8 }}>🎧 HÖREN · WORT</div>
      <Card style={{ textAlign: 'center', marginBottom: 14 }}>
        <button onClick={() => speak(word.kana)} aria-label="Wort anhören"
          style={{ background: `${C.indigo}15`, border: `1px solid ${C.indigo}40`, borderRadius: 40, width: 72, height: 72, fontSize: 32, cursor: 'pointer', margin: '0 auto 8px' }}>🔊</button>
        <div style={{ fontSize: 13, color: C.textMuted }}>Was bedeutet dieses Wort?</div>
      </Card>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
        {options.map(o => {
          const fb = feedbackColor(!answered ? 'neutral' : o.kana === word.kana ? 'correct' : o.kana === picked ? 'wrong' : 'neutral')
          return (
            <button key={o.kana} onClick={() => !answered && setPicked(o.kana)} disabled={answered}
              style={{ padding: '12px 8px', minHeight: 56, borderRadius: 8, border: `2px solid ${fb.border}`, background: fb.bg, fontSize: 14, fontWeight: 600, color: C.sumi, fontFamily: 'inherit', cursor: answered ? 'default' : 'pointer' }}>
              {o.emoji && <span style={{ fontSize: 20, marginRight: 6 }}>{o.emoji}</span>}{o.de}
            </button>
          )
        })}
      </div>
      {answered && (<>
        <Card style={{ textAlign: 'center', marginBottom: 12 }}>
          <div style={{ fontWeight: 700, color: right ? C.matcha : C.shu, marginBottom: 6 }}>{right ? '✓ Richtig!' : '✗ Noch nicht'}</div>
          <button onClick={() => speak(word.kana)} aria-label={`Anhören: ${word.kana}`} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.sumi, fontFamily: 'inherit' }}>
            <span style={{ fontFamily: JP, fontSize: 24 }}>{word.kana}</span>
            <span style={{ fontSize: 14, color: C.textMuted }}> · {word.de} 🔊</span>
          </button>
        </Card>
        <Btn onClick={() => onDone(right)} style={{ width: '100%' }}>Weiter →</Btn>
      </>)}
    </div>
  )
}

// Was bei einer Aufgabe richtig gewesen wäre – für die Liste am Ende.
function taskText(task) {
  if (task.kind === 'word') return { jp: task.word.kana, de: task.word.de, say: task.word.kana }
  const s = sentenceInfo(task.key)
  return { jp: s?.jp || '', furi: s?.furi || null, de: s?.de || '', say: s?.say || '' }
}

// Ende „bestanden“: Stempel, Ergebnis, Kann-Satz mit Beispiel, dann der nächste Schritt.
export function CheckPassed({ stage, correct, total, firstPass = false, onClose }) {
  const say = sentenceSay(sentenceById(stage.canDoSentence))
  return (
    <div data-testid="check-passed" style={{ textAlign: 'center' }}>
      <div className="hanko-in" style={{ width: 132, margin: '8px auto 10px' }}>
        <Stamp place={stage.place} look="stamped" style={{ transform: 'rotate(-7deg)' }} />
      </div>
      <h2 style={{ fontSize: 22, color: C.matcha, margin: '0 0 4px' }}>Geschafft – {correct} von {total}</h2>
      <p style={{ fontSize: 14, color: C.textMuted, margin: '0 0 14px' }}>Der Stempel für „{stage.title}“ ist drin.</p>
      {firstPass && <p style={{ fontWeight: 700, color: C.shu, margin: '0 0 14px' }}>+{XP_PER_CHECK} XP</p>}
      <Card style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: C.sumi, lineHeight: 1.45 }}>{stage.canDo}</div>
        <button onClick={() => speak(say)} aria-label={`Anhören: ${stage.canDoJp}`}
          style={{ background: 'none', border: 'none', padding: '8px 4px 2px', fontFamily: JP, fontSize: 18, color: C.indigo, cursor: 'pointer' }}>{stage.canDoJp} 🔊</button>
      </Card>
      <JourneyNext onClose={onClose} closeLabel="Zurück zur Reise" skip={a => a.action === 'check' && a.stageId === stage.id} />
    </div>
  )
}

// Ende „noch nicht“: die offenen Sätze zum Nachhören, dann nochmal oder gezielt üben.
export function CheckNotYet({ stage, correct, total, wrong, stamped = false, onRetry, onPractice, onClose }) {
  const keys = wrong.filter(t => t.kind === 'sentence').map(t => t.key)
  const items = wrong.map(t => ({ id: t.id, ...taskText(t) }))
  return (
    <div data-testid="check-not-yet">
      <h2 style={{ fontSize: 20, color: C.indigo, textAlign: 'center', margin: '8px 0 6px' }}>Noch nicht ganz – {correct} von {total} richtig</h2>
      <p style={{ fontSize: 14, color: C.sumi, lineHeight: 1.6, textAlign: 'center', margin: '0 0 16px' }}>
        {stamped
          ? `Dein Stempel für „${stage.title}“ bleibt. Hör dir das hier noch einmal in Ruhe an.`
          : `Für den Stempel reichen ${checkNeeded(total)} richtige. Hör dir das hier in Ruhe an – du kannst es jederzeit noch einmal versuchen.`}
      </p>
      <div style={{ marginBottom: 18 }}>
        {items.map(x => (
          <Card key={x.id} style={{ marginBottom: 8, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontFamily: JP, fontSize: 17, lineHeight: x.furi ? 1.9 : undefined, color: C.sumi }}>{x.furi ? renderFuri(x.furi) : x.jp}</span>
              <span style={{ display: 'block', fontSize: 13, color: C.textMuted }}>{x.de}</span>
            </span>
            <button onClick={() => speak(x.say)} aria-label={`Anhören: ${x.jp}`} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', flexShrink: 0, minWidth: 40, minHeight: 40 }}>🔊</button>
          </Card>
        ))}
      </div>
      <Btn onClick={onRetry} style={{ width: '100%', marginBottom: 10 }}>Nochmal versuchen</Btn>
      {keys.length > 0 && onPractice && (
        <Btn variant="secondary" onClick={() => onPractice(keys)} style={{ width: '100%', marginBottom: 10 }}>🎯 Falsche Sätze üben</Btn>
      )}
      <Btn variant="ghost" onClick={onClose} style={{ width: '100%' }}>Zurück zur Reise</Btn>
    </div>
  )
}

export function StageCheck({ stageId, onClose, onPractice, speechSupported = SPEECH_INPUT_SUPPORTED }) {
  const { progress, settings, saveCheck } = useContext(ProgressCtx)
  const stage = STAGE_BY_ID[stageId]
  const makeDeck = () => stageCheckDeck(stageId, { speechSupported, progress })
  const [deck, setDeck] = useState(makeDeck)
  const [started, setStarted] = useState(false)
  const [results, setResults] = useState([])   // true/false je beantworteter Aufgabe
  const [firstPass, setFirstPass] = useState(false)
  // Schon vor diesem Durchgang gestempelt? Schnappschuss – der Abschluss selbst ändert es.
  const [stampBefore] = useState(() => stageStamp(stageId, progress, settings))
  const hadStamp = isStamped(stampBefore)
  const faded = stampBefore === 'faded'

  const total = deck.length
  const pos = results.length
  const finished = started && total > 0 && pos >= total
  const correct = results.filter(Boolean).length
  const task = deck[pos]

  const answer = ok => {
    const next = [...results, !!ok]
    setResults(next)
    if (next.length < total) return
    const right = next.filter(Boolean).length
    setFirstPass(stageCheckPassed(right, total) && !progress?.checks?.[stageId]?.passed)
    saveCheck?.(stageId, { correct: right, total })
  }
  const retry = () => { setDeck(makeDeck()); setResults([]); setFirstPass(false) }

  let content
  if (!stage || total === 0) {
    content = (
      <div style={{ textAlign: 'center', marginTop: 30 }}>
        <p style={{ color: C.textMuted, marginBottom: 16 }}>Für diese Etappe gibt es noch keinen Check.</p>
        <Btn onClick={onClose} style={{ width: '100%' }}>Zurück zur Reise</Btn>
      </div>
    )
  } else if (!started) {
    content = (
      <div data-testid="check-intro" style={{ textAlign: 'center' }}>
        <div style={{ width: 104, margin: '10px auto 14px' }}><Stamp place={stage.place} look={hadStamp ? stampBefore : 'ready'} /></div>
        <h2 style={{ fontSize: 20, color: C.indigo, margin: '0 0 8px' }}>{stage.title}</h2>
        <p style={{ fontSize: 15, color: C.sumi, lineHeight: 1.6, margin: '0 0 8px' }}>
          {total} kurze Aufgaben aus dieser Etappe, je ein Versuch. Ab {checkNeeded(total)} richtigen {faded ? 'ist dein verblasster Stempel wieder frisch' : hadStamp ? 'ist der Check bestanden' : 'bekommst du den Stempel'}.
        </p>
        {isEarlyStamp(stageId, stampBefore, progress) && <p style={{ fontSize: 13, color: C.sumi, lineHeight: 1.6, margin: '0 0 8px' }}>{EARLY_STAMP_NOTE}</p>}
        <p style={{ fontSize: 13, color: C.textMuted, lineHeight: 1.6, margin: '0 0 20px' }}>
          Freiwillig und beliebig oft – {hadStamp ? 'deinen Stempel behältst du in jedem Fall, und ' : ''}deine Wiederholungen ändern sich dadurch nicht.
        </p>
        <Btn onClick={() => setStarted(true)} style={{ width: '100%', marginBottom: 10 }}>Los geht’s →</Btn>
        <Btn variant="ghost" onClick={onClose} style={{ width: '100%' }}>Später</Btn>
      </div>
    )
  } else if (finished) {
    content = stageCheckPassed(correct, total)
      ? <CheckPassed stage={stage} correct={correct} total={total} firstPass={firstPass} onClose={onClose} />
      : <CheckNotYet stage={stage} correct={correct} total={total} wrong={deck.filter((_, i) => !results[i])} stamped={hadStamp}
          onRetry={retry} onPractice={onPractice} onClose={onClose} />
  } else if (task.kind === 'word') {
    content = <WordHearTask key={`${task.id}-${pos}`} task={task} onDone={answer} />
  } else {
    content = <SentenceCard key={`${task.id}-${pos}`} sentenceKey={task.key} format={task.format} extraTiles={task.extra} speechSupported={speechSupported} check onRate={q => answer(q >= 3)} />
  }

  return (
    <div data-testid="stage-check" style={{ position: 'fixed', inset: 0, background: C.washi, display: 'flex', flexDirection: 'column', zIndex: 100 }}>
      <div style={{ padding: '12px 16px', background: '#fff', borderBottom: `1px solid ${C.washiDark}`, display: 'flex', alignItems: 'center', gap: 10 }}>
        <button onClick={onClose} aria-label="Schließen" style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: C.textMuted }}>✕</button>
        <div style={{ flex: 1, height: 6, background: C.washiDark, borderRadius: 3, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${total ? Math.round((pos / total) * 100) : 0}%`, background: C.shu, borderRadius: 3, transition: 'width 0.3s' }} />
        </div>
        <span style={{ fontSize: 12, color: C.textMuted }}>{started && !finished ? `${pos + 1}/${total} · ` : ''}印 {stage?.title || ''}</span>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: 20 }}>
        <div style={{ maxWidth: 440, margin: '0 auto' }}>{content}</div>
      </div>
    </div>
  )
}
