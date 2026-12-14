import { useState, useMemo, useEffect, useContext } from 'react'
import { C, JP } from '../../theme.js'
import { ProgressCtx } from '../../state/ProgressContext.js'
import { speak } from '../../lib/speech.js'
import { shuffled, feedbackColor } from '../../lib/srs.js'
import { XP_PER_CARD } from '../../lib/xp.js'
import { minutesFor, scoreQuickTest } from '../../lib/comeback.js'
import { backlogSpreadDays, backlogPerDay } from '../../useProgress.js'
import { cardCount } from '../../lib/reviewPlan.js'
import { Card, Btn, Emoji } from '../ui.jsx'
import { UebenHead } from '../ueben.jsx'
import { BuildStep } from '../BuildStep.jsx'

// ─── Willkommens-Karte nach einer Pause (Logik: lib/comeback.js) ─────────────
// Steht auf der Reise anstelle des Tageskopfs, solange der Ablauf offen ist. Ohne
// Sperre: „Weiter auf der Reise“ bleibt darunter antippbar. Keine Fällig-Gesamtzahl
// und keine Serie in der ersten Ansicht – nur, was heute ansteht.

const STEP_LABEL = {
  test: () => 'Kurz-Test: was sitzt noch? (optional)',
  recap: () => 'Was bisher geschah',
  cards: ({ cards, done }) => (done ? 'Karten aufgefrischt' : `${cardCount(cards)} auffrischen`),
  scene: ({ scene }) => `Szene „${scene?.title || ''}“ noch einmal sprechen`,
}

function intro(state, cards) {
  const days = `${state.gap} Tage`
  if (state.stage === 'kurz') return `${days} Pause – heute ca. ${minutesFor(cards)} Min. Auffrischung.`
  if (state.stage === 'pause') return `${days} Pause. Drei kurze Schritte bringen dich zurück in die Geschichte.`
  return `${days} Pause. Ein kurzer Test zeigt, was noch sitzt – danach frischen wir gezielt auf.`
}


// cardsOpen = tatsächliche Größe des offenen Karten-Decks (reviewPlan: comebackOpenDeck),
// nicht die Soll-Zahl state.cards – sonst stünde „20 Karten“ über einem Deck mit 3.
export function WelcomeBack({ state, steps, step, doneSteps, scene, cardsOpen = state.cards, backlogCount = 0, refresh = [],
  onTest, onSkipTest, onRecap, onCards, onScene, onSkipScene, onFinish, onPractice }) {
  const days = backlogSpreadDays(backlogCount)
  return (
    <Card style={{ marginBottom: 12, border: `1px solid ${C.matcha}55`, background: `linear-gradient(180deg, ${C.matcha}10, #fff 70%)` }}>
      <div style={{ fontSize: 11, color: C.matcha, fontWeight: 700, letterSpacing: 1, marginBottom: 4 }}>WILLKOMMEN ZURÜCK</div>
      <h3 style={{ fontSize: 18, fontFamily: JP, color: C.indigo, margin: '0 0 6px' }}>Schön, dass du wieder da bist</h3>
      <p style={{ fontSize: 13, color: C.sumi, lineHeight: 1.55, margin: '0 0 12px' }}>{intro(state, cardsOpen || state.cards)}</p>

      {steps.length > 1 && (
        <ol style={{ listStyle: 'none', padding: 0, margin: '0 0 12px' }}>
          {steps.map(s => {
            const done = !!doneSteps[s]
            const cur = s === step
            return (
              <li key={s} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '3px 0', color: done ? C.textMuted : C.sumi, fontWeight: cur ? 700 : 400 }}>
                <span style={{ width: 18, textAlign: 'center', color: done ? C.matcha : cur ? C.shu : C.textMuted }}>{done ? '✓' : cur ? '●' : '○'}</span>
                <span style={{ textDecoration: done ? 'line-through' : 'none' }}>{STEP_LABEL[s]({ cards: cardsOpen, done, scene })}</span>
              </li>
            )
          })}
        </ol>
      )}

      {refresh.length > 0 && (
        <div style={{ background: '#FFF7E6', border: '1px solid #E8A02055', borderRadius: 10, padding: '8px 12px', marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: '#B07800', fontWeight: 700, marginBottom: 4 }}>Auffrischen empfohlen</div>
          {refresh.map(r => (
            <div key={r.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '2px 0' }}>
              <span style={{ flex: 1 }}><span style={{ fontFamily: JP, color: C.indigo }}>{r.world}</span> <span style={{ color: C.textMuted }}>· {r.sub}</span></span>
              {r.chapterId && onPractice && (
                <button onClick={() => onPractice(r.chapterId)} style={{ background: 'none', border: `1px solid ${C.washiDark}`, borderRadius: 999, padding: '3px 10px', fontSize: 12, color: C.indigo, fontWeight: 600, cursor: 'pointer' }}>Üben</button>
              )}
            </div>
          ))}
        </div>
      )}

      {step === 'test' && (<>
        <Btn onClick={onTest} style={{ width: '100%', marginBottom: 8 }}>Kurz-Test starten →</Btn>
        <Btn onClick={onSkipTest} variant="ghost" style={{ width: '100%' }}>Test überspringen</Btn>
      </>)}
      {step === 'recap' && <Btn onClick={onRecap} style={{ width: '100%' }}>📖 Was bisher geschah →</Btn>}
      {step === 'cards' && <Btn onClick={onCards} style={{ width: '100%' }}>🌱 {cardCount(cardsOpen)} auffrischen →</Btn>}
      {step === 'scene' && (<>
        <Btn onClick={onScene} style={{ width: '100%', marginBottom: 8 }}>💬 Szene sprechen →</Btn>
        <Btn onClick={onSkipScene} variant="ghost" style={{ width: '100%' }}>Szene überspringen</Btn>
      </>)}
      {step === 'finish' && (<>
        <p style={{ fontSize: 13, color: C.sumi, lineHeight: 1.55, margin: '0 0 10px' }}>
          {backlogCount > 0
            ? `Zum Schluss verteilen wir den übrigen Rückstand über ${days === 1 ? 'den nächsten Tag' : `die nächsten ${days} Tage`} – höchstens ${backlogPerDay(backlogCount)} Karten am Tag statt eines Bergs.`
            : 'Es wartet kein Rückstand auf dich – du kannst direkt weiterreisen.'}
        </p>
        <Btn onClick={onFinish} style={{ width: '100%' }}>Fertig – weiter auf der Reise →</Btn>
      </>)}

      {state.week && (
        <p style={{ fontSize: 11, color: C.textMuted, margin: '10px 0 0', lineHeight: 1.5 }}>
          Die nächsten Tage sind Tagesumfang und Tagesziel halbiert – sanft wieder reinkommen.
        </p>
      )}
    </Card>
  )
}

// ─── „Was bisher geschah“ ───────────────────────────────────────────────────
// Die letzten Story-Beats als Vollbild, jeder japanische Satz mit Audio.
export function StoryRecap({ beats, onDone, onClose }) {
  useEffect(() => {
    const first = beats.find(b => b.jp)
    if (first) speak(first.jp.replace(/\([^)]*\)/g, ''))
  }, []) // eslint-disable-line
  return (
    <div style={{ position: 'fixed', inset: 0, background: C.washi, display: 'flex', flexDirection: 'column', zIndex: 100 }}>
      <div style={{ padding: '12px 16px', background: '#fff', borderBottom: `1px solid ${C.washiDark}`, display: 'flex', alignItems: 'center', gap: 10 }}>
        <button onClick={onClose} aria-label="Schließen" style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: C.textMuted }}>✕</button>
        <h3 style={{ fontSize: 15, fontFamily: JP, color: C.indigo }}>📖 Was bisher geschah</h3>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: 20 }}>
        {beats.map((b, i) => (
          <div key={i} style={{ marginBottom: 18 }}>
            {(i === 0 || beats[i - 1].chapterId !== b.chapterId) && (
              <div style={{ fontSize: 11, color: C.shu, fontWeight: 700, letterSpacing: 1, marginBottom: 6 }}>{b.title.toUpperCase()}</div>
            )}
            {b.jp && (
              <div style={{ background: `${C.indigo}0D`, borderRadius: 8, padding: 10, marginBottom: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 20, fontFamily: JP, color: C.sumi, lineHeight: 1.9 }}>{b.jp.replace(/\([^)]*\)/g, '')}</span>
                <button onClick={() => speak(b.jp.replace(/\([^)]*\)/g, ''))} aria-label="Anhören" style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, flexShrink: 0 }}>🔊</button>
              </div>
            )}
            {b.tr && <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>„{b.tr}“</div>}
            {b.text && <p style={{ fontSize: 15, color: C.sumi, lineHeight: 1.7, margin: 0 }}>{b.text}</p>}
          </div>
        ))}
        <Btn onClick={onDone} style={{ width: '100%', marginTop: 8 }}>Weiter →</Btn>
      </div>
    </div>
  )
}

// ─── Kurz-Test nach langer Pause ─────────────────────────────────────────────
// Aufgaben aus lib/comeback.js: buildQuickTest. Abbrechbar (✕ = überspringen, nichts
// wird gespeichert). onDone(results) mit { [taskId]: true|false }.
const STATUS_TEXT = { auffrischen: 'auffrischen', ok: 'sitzt größtenteils', sicher: 'sitzt sicher' }
const STATUS_COLOR = { auffrischen: '#B07800', ok: C.indigo, sicher: C.matcha }

function ChoiceTask({ task, onAnswer }) {
  const { awardXp } = useContext(ProgressCtx)
  const [ans, setAns] = useState(null)
  const listen = task.kind === 'listen'
  const options = useMemo(() => (listen ? task.options : shuffled(task.step.options)), [task]) // eslint-disable-line
  const answer = listen ? task.answer : task.step.answer
  useEffect(() => { speak(listen ? task.say : task.step.line) }, [task]) // eslint-disable-line
  const choose = o => {
    if (ans != null) return
    setAns(o)
    if (o === answer) awardXp(XP_PER_CARD)
    onAnswer(o === answer)
  }
  return (
    <div style={{ textAlign: 'center' }}>
      {listen ? (
        <>
          <button onClick={() => speak(task.say)} aria-label="Noch einmal anhören" style={{ background: `${C.indigo}15`, border: `1px solid ${C.indigo}40`, borderRadius: 50, width: 76, height: 76, fontSize: 32, cursor: 'pointer', margin: '0 auto 14px' }}>🔊</button>
          <p style={{ fontWeight: 500, marginBottom: 14, color: C.textMuted }}>Was bedeutet der Satz?</p>
        </>
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, textAlign: 'left' }}>
            <Emoji name={task.step.emoji} size={48} />
            <div style={{ background: '#fff', border: `1px solid ${C.washiDark}`, borderRadius: 12, padding: '10px 14px', flex: 1 }}>
              <span style={{ fontSize: 20, fontFamily: JP, color: C.sumi }}>{task.step.line}</span>
            </div>
          </div>
          <p style={{ fontWeight: 500, marginBottom: 14, color: C.textMuted }}>{task.step.prompt}</p>
        </>
      )}
      <div style={{ display: 'grid', gap: 10 }}>
        {options.map(o => {
          const fb = feedbackColor(ans == null ? 'neutral' : o === answer ? 'correct' : o === ans ? 'wrong' : 'neutral')
          const isJa = /[぀-ヿ一-龯]/.test(o)
          return (
            <button key={o} onClick={() => choose(o)} style={{ padding: '12px 14px', borderRadius: 10, border: `2px solid ${fb.border}`, background: fb.bg, color: C.sumi, fontSize: isJa ? 18 : 15, fontFamily: isJa ? JP : 'inherit', cursor: ans == null ? 'pointer' : 'default' }}>{o}</button>
          )
        })}
      </div>
      {ans != null && listen && (
        <div style={{ marginTop: 12, fontSize: 14, color: C.sumi }}><span style={{ fontFamily: JP }}>{task.say}</span> — „{task.answer}“</div>
      )}
      {ans != null && !listen && task.step.tr && (
        <div style={{ marginTop: 12, fontSize: 14, color: C.sumi }}><span style={{ fontFamily: JP }}>{task.step.answer}</span> — „{task.step.tr}“</div>
      )}
    </div>
  )
}

export function QuickTest({ tasks, onDone, onClose }) {
  const [idx, setIdx] = useState(0)
  const [results, setResults] = useState({})
  const [answered, setAnswered] = useState(false)
  const task = tasks[idx]

  if (!task) {
    const scores = scoreQuickTest(tasks, results)
    return (
      <div style={{ position: 'fixed', inset: 0, background: C.washi, zIndex: 100, overflow: 'auto' }}>
        <div style={{ padding: 20, maxWidth: 480, margin: '0 auto' }}>
          <UebenHead title="Kurz-Test" onClose={() => onDone(results)} closeSize={44} />
          <Card style={{ textAlign: 'center', padding: '20px 16px', marginBottom: 12 }}>
            <div style={{ fontSize: 40 }}>🧭</div>
            <p style={{ fontWeight: 600, fontSize: 17, color: C.sumi, margin: '8px 0 4px' }}>So sitzt deine Reise</p>
            <p style={{ fontSize: 13, color: C.textMuted, margin: 0 }}>Was noch sitzt, musst du nicht einzeln wiederholen. Den Rest frischen wir gezielt auf.</p>
          </Card>
          {scores.map(s => (
            <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: `1px solid ${C.washiDark}`, borderRadius: 10, padding: '10px 12px', marginBottom: 8 }}>
              <span style={{ flex: 1, fontFamily: JP, color: C.indigo }}>{s.world}</span>
              <span style={{ fontSize: 12, color: C.textMuted }}>{s.correct}/{s.total}</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: STATUS_COLOR[s.status] }}>{STATUS_TEXT[s.status]}</span>
            </div>
          ))}
          <Btn onClick={() => onDone(results)} style={{ width: '100%', marginTop: 8 }}>Weiter →</Btn>
        </div>
      </div>
    )
  }

  const answer = ok => { setResults(r => ({ ...r, [task.id]: ok })); setAnswered(true) }
  const next = () => { setAnswered(false); setIdx(i => i + 1) }
  return (
    <div style={{ position: 'fixed', inset: 0, background: C.washi, zIndex: 100, overflow: 'auto' }}>
      <div style={{ padding: 20, maxWidth: 480, margin: '0 auto' }}>
        <UebenHead title={`Kurz-Test · ${task.world}`} idx={idx} total={tasks.length} onClose={onClose} closeSize={44} />
        {task.kind === 'build' ? (
          <BuildStep key={task.id} step={task.step} onSolved={ok => answer(!!ok)} />
        ) : (
          <ChoiceTask key={task.id} task={task} onAnswer={answer} />
        )}
        {answered && <Btn onClick={next} style={{ width: '100%', marginTop: 16 }}>{idx === tasks.length - 1 ? 'Auswertung →' : 'Weiter →'}</Btn>}
      </div>
    </div>
  )
}
