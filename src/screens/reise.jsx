import { useState, useRef, useEffect, useMemo, useCallback, useContext } from 'react'
import { C, JP } from '../theme.js'
import { ProgressCtx } from '../state/ProgressContext.js'
import { isDue } from '../useProgress.js'
import { KANA_LESSON_BY_ID } from '../data/kana.js'
import { WORD_BLOCKS } from '../data/words.js'
import { GRAMMAR } from '../data/grammar.js'
import { STORY_TOKENS, CHAPTER_BY_ID } from '../data/chapters.js'
import { PATH } from '../data/path.js'
import { XP_PER_KANA, XP_PER_CARD, XP_PER_WORD, XP_PER_GRAMMAR, XP_PER_CHAPTER, XP_PER_DIALOG, XP_PER_TALK } from '../lib/xp.js'
import { DIALOGS } from '../data/dialogs.js'
import { TALK_BY_ID } from '../data/talks.js'
import { speak } from '../lib/speech.js'
import { hasApiKey } from '../lib/claude.js'
import { srsItemInfo, cardDirection, shuffled, feedbackColor } from '../lib/srs.js'
import { chapterSrsKeys, newChapterWords, chapterStarsShown, computeAllChapterStars, shouldTypeSentence, chapterFlowStart, chapterFlowStep, chapterFlowAnswer, chapterFlowAdvance, chapterFlowIsLast } from '../lib/chapters.js'
import { comebackOpenDeck, backlogKeys, strongWorldDueKeys, nodeCardKeys } from '../lib/reviewPlan.js'
import { isSentenceKey } from '../lib/sentences.js'
import { comebackState, comebackSteps, nextComebackStep, recapBeats, lastMasteredScene, buildQuickTest, scoreQuickTest, etappeStatusPatch, refreshWorlds, quickTestDone, comebackMemoSteps, comebackSceneScaffold } from '../lib/comeback.js'
import { nextAction, stationCardSummary } from '../lib/today.js'
import { talkForScene, talkGate } from '../lib/talk.js'
import { grammarKey, grammarKeys } from '../lib/grammarSrs.js'
import { renderFuri, furiPlain } from '../lib/furigana.jsx'
import { sceneTorii, buildBackdrop, roadPath, STATE_PALETTE } from '../lib/scene.jsx'
import { isNodeDone, requiredTally, pathNodeMeta, stationStates, mapStates, layoutMap, goalStars, PLAYABLE_STATES, LAYOUT } from '../lib/path.js'
import { Emoji, Btn, Stars } from '../components/ui.jsx'
import { DrawCanvas } from '../components/kana.jsx'
import { KanjiOrigin, StoryLine } from '../components/japanese.jsx'
import { BuildStep } from '../components/BuildStep.jsx'
import { Flashcard } from '../components/Flashcard.jsx'
import { JourneyNext } from '../components/JourneyNext.jsx'
import { useReview } from '../hooks/useReview.js'
import { WelcomeBack, StoryRecap, QuickTest } from '../components/reise/WelcomeBack.jsx'
import { TodayBar, TodayInfo } from '../components/reise/TodayBar.jsx'
import { StationSheet } from '../components/reise/StationSheet.jsx'
import { LessonPlayer, BlockCourse, GrammarLesson, DialogPlay } from './players.jsx'
import TalkPlay from './talk.jsx'

// Erledigte Schritte des Willkommens-Ablaufs (Rückblick, Test, Szene), je Rückkehr
// (comebackAt): dauerhaft im Lernstand (comebackMemo, übersteht einen App-Neustart) und
// zusätzlich in der Sitzung – das greift sofort und auch, wenn das Speichern scheitert.
// Die Karten zählen über `lr` im Lernstand, der Abschluss über comebackDone.
const memoKey = at => `tabi_comeback_${at}`
function readMemo(at) {
  if (!at) return {}
  try { return JSON.parse(sessionStorage.getItem(memoKey(at)) || '{}') || {} } catch (e) { return {} }
}
function writeMemo(at, memo) {
  if (!at) return
  try { sessionStorage.setItem(memoKey(at), JSON.stringify(memo)) } catch (e) { /* egal */ }
}

// ─── Geschichts-Kapitel: Übungs-Schritte + Player ────────────────────────────

// Auswahl-Übung (deckt tap/sign/listen/dialog/gap/tf ab): Reiz + Optionen + Auflösung.
// onSolved(ok): ok = beim ersten (einzigen) Versuch richtig – ChapterPlayer sammelt
// die falschen für den Nochmal-Block.
function ChoiceStep({ step, onSolved }) {
  const { awardXp } = useContext(ProgressCtx)
  const [ans, setAns] = useState(null)
  const revealed = ans != null

  // Optionen pro Schritt einmalig mischen (sonst steht die Lösung immer zuerst).
  const mixedOpts = useMemo(() => step.options ? shuffled(step.options) : null, [step])

  // Abruf OHNE deutsche Krücke: pic (Bild→Schrift), audio (Audio→Schrift),
  // pic_choice (Schrift→Bild). Deutsch erscheint NUR im Feedback nach der Antwort.
  let options, answerValue, emojiOptions = false
  if (step.kind === 'pic_choice') { options = mixedOpts.map(n => ({ value: n, emoji: n })); answerValue = step.answer; emojiOptions = true }
  else if (step.kind === 'tf') { options = [{ value: 'Ja' }, { value: 'Nein' }]; answerValue = step.answer ? 'Ja' : 'Nein' }
  else { options = mixedOpts.map(o => ({ value: o })); answerValue = step.answer } // pic, audio, sign, dialog, gap

  const prompt = step.prompt || (step.kind === 'pic' ? 'Welches Wort passt?' : step.kind === 'audio' ? 'Was hörst du?' : step.kind === 'pic_choice' ? 'Welches Bild passt?' : '')

  useEffect(() => { if (step.kind === 'audio') speak(step.say) }, []) // eslint-disable-line

  const choose = (v) => { if (revealed) return; setAns(v); const ok = v === answerValue; if (ok) awardXp(XP_PER_CARD); onSolved(ok) }

  // Feedback-Glosse (Deutsch ERST hier): Schrift — „Bedeutung".
  let gloss = ''
  if (step.de) gloss = (step.jp || step.answer || '') + ' — „' + step.de + '"'
  else if (step.tr) gloss = (step.line || step.sign || '') + ' — „' + step.tr + '"'

  return (
    <div style={{ textAlign: 'center' }}>
      {step.kind === 'pic' && <div style={{ marginBottom: 14 }}><Emoji name={step.emoji} size={76} /></div>}
      {step.kind === 'pic_choice' && <div style={{ fontSize: 42, fontFamily: JP, color: C.sumi, marginBottom: 14 }}>{step.jp}</div>}
      {step.kind === 'audio' && (
        <button onClick={() => speak(step.say)} style={{ background: `${C.indigo}15`, border: `1px solid ${C.indigo}40`, borderRadius: 50, width: 76, height: 76, fontSize: 32, cursor: 'pointer', margin: '0 auto 14px' }}>🔊</button>
      )}
      {step.kind === 'sign' && (
        <div style={{ display: 'inline-block', background: '#1E4368', color: '#fff', borderRadius: 10, padding: '14px 26px', marginBottom: 14 }}>
          <span style={{ fontSize: 34, fontFamily: JP }}>{step.sign}</span>
        </div>
      )}
      {step.kind === 'dialog' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, textAlign: 'left' }}>
          <Emoji name={step.emoji} size={48} />
          <div style={{ background: '#fff', border: `1px solid ${C.washiDark}`, borderRadius: 12, padding: '10px 14px', flex: 1 }}>
            <span style={{ fontSize: 20, fontFamily: JP, color: C.sumi }}>{step.line}</span>
          </div>
        </div>
      )}
      {step.kind === 'tf' && (
        <div style={{ marginBottom: 12 }}>
          <Emoji name={step.emoji} size={72} />
          <div style={{ fontSize: 26, fontFamily: JP, color: C.sumi, marginTop: 8 }}>{step.jp}</div>
        </div>
      )}
      {step.kind === 'gap' && (
        <div style={{ fontSize: 28, fontFamily: JP, color: C.sumi, marginBottom: 12 }}>
          {step.text.split('＿').map((part, i, arr) => (
            <span key={i}>{part}{i < arr.length - 1 && <span style={{ display: 'inline-block', minWidth: 34, borderBottom: `2px solid ${C.shu}`, color: C.shu }}>＿</span>}</span>
          ))}
        </div>
      )}

      {prompt && <p style={{ fontWeight: 500, marginBottom: 14, color: C.textMuted }}>{prompt}</p>}

      <div style={{ display: emojiOptions ? 'flex' : 'grid', gridTemplateColumns: step.kind === 'tf' ? '1fr 1fr' : '1fr', gap: 10, justifyContent: 'center' }}>
        {options.map(o => {
          const correct = o.value === answerValue, chosen = o.value === ans
          const fb = feedbackColor(!revealed ? 'neutral' : correct ? 'correct' : chosen ? 'wrong' : 'neutral')
          const isJa = /[぀-ヿ一-龯]/.test(o.value)
          return (
            <button key={o.value} onClick={() => choose(o.value)} disabled={revealed}
              style={{
                padding: emojiOptions ? 10 : '12px 14px', borderRadius: 10, border: `2px solid ${fb.border}`,
                background: fb.bg,
                cursor: revealed ? 'default' : 'pointer', flex: emojiOptions ? 1 : undefined,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                fontSize: isJa ? 22 : 15, fontFamily: isJa ? JP : 'inherit',
                fontWeight: 600, color: C.sumi,
              }}>
              {o.emoji ? <Emoji name={o.emoji} size={52} /> : <span>{o.value}</span>}
            </button>
          )
        })}
      </div>

      {revealed && (
        <p style={{ marginTop: 14, fontWeight: 600, color: ans === answerValue ? C.matcha : C.shu }}>
          {ans === answerValue ? '✓ Richtig!' : (emojiOptions ? '✗ Leider falsch' : `✗ Richtig: ${answerValue}`)}
          {gloss && <span style={{ display: 'block', fontWeight: 400, fontSize: 13, color: C.textMuted, marginTop: 4 }}>{gloss}</span>}
        </p>
      )}
    </div>
  )
}

// Wort-Einführungskarte: Bild + Schrift + Lesung + Audio. Deutsch nur einmal.
function IntroStep({ step }) {
  return (
    <div style={{ textAlign: 'center', padding: '8px 0' }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: C.indigo, marginBottom: 12 }}>NEUES WORT</div>
      <div style={{ width: 96, height: 96, borderRadius: 20, background: '#EAF0EA', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <Emoji name={step.emoji} size={56} />
      </div>
      <div style={{ fontSize: 13, color: C.textMuted, marginTop: 12 }}>{step.reading}</div>
      <div style={{ fontSize: 48, fontFamily: JP, color: C.sumi, lineHeight: 1.1 }}>{step.jp}</div>
      <button onClick={() => speak(step.say || step.reading || step.jp)}
        style={{ marginTop: 12, display: 'inline-flex', alignItems: 'center', gap: 6, background: `${C.indigo}15`, border: `1px solid ${C.indigo}40`, color: C.indigo, borderRadius: 20, padding: '7px 16px', fontSize: 14, cursor: 'pointer' }}>
        🔊 Anhören
      </button>
      <div style={{ fontSize: 13, color: C.textMuted, paddingTop: 10, borderTop: `1px solid ${C.washiDark}`, maxWidth: 260, margin: '14px auto 0' }}>
        Bedeutung: <strong style={{ color: C.sumi }}>{step.de}</strong>
      </div>
      <div style={{ maxWidth: 320, margin: '14px auto 0' }}>
        <KanjiOrigin jp={step.jp} />
      </div>
    </div>
  )
}

// Nachzeichnen (produktiver Abruf): das Zeichen selbst auf die Fläche schreiben.
function TraceStep({ step }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <p style={{ fontWeight: 500, marginBottom: 4 }}>
        Schreibe nach: <span style={{ fontFamily: JP, fontSize: 24 }}>{step.char}</span>
      </p>
      <p style={{ fontSize: 13, color: C.textMuted, marginBottom: 12 }}>{step.reading}{step.de ? ' · ' + step.de : ''}</p>
      <DrawCanvas char={step.char} />
    </div>
  )
}


// Spielt ein Geschichts-Kapitel: Erzählbeats + abwechslungsreiche Übungen.
// Fehler haben Folgen: Bewertete Schritte (Auswahl, Satzbau) melden, ob sie beim ersten
// Versuch saßen; die falschen kommen am Ende als „Nochmal“-Block (höchstens 3,
// lib/chapters.js: chapterFlow*). Erst danach der Abschluss. Sterne und Abschluss-XP
// ändert der Block nicht (Sterne messen den Wiederholungsplan, nicht diese Runde).
export function ChapterPlayer({ chapter, alreadyDone, onComplete, onClose }) {
  const { progress: userProg } = useContext(ProgressCtx)
  const [flow, setFlow] = useState(chapterFlowStart)
  const [solved, setSolved] = useState(false)
  const steps = chapter.steps
  const total = steps.length
  const finished = flow.finished
  const inRetry = flow.round === 'retry'
  const stepIdx = chapterFlowStep(flow)
  const cur = steps[stepIdx]
  const noGate = cur.kind === 'story' || cur.kind === 'intro' || cur.kind === 'trace'
  const canContinue = noGate || solved
  const isLastStep = chapterFlowIsLast(flow, total)
  // Fortschritt über beide Runden: erste Runde + Nochmal-Block.
  const allSteps = total + flow.retry.length
  const doneSteps = finished ? allSteps : inRetry ? total + flow.pos : flow.step
  const progress = Math.round((doneSteps / allSteps) * 100)
  // Schlüssel je gespielter Position: derselbe Schritt im Nochmal-Block startet frisch.
  const stepKey = inRetry ? `r${flow.pos}` : `m${flow.step}`

  const onSolved = ok => { setSolved(true); setFlow(f => chapterFlowAnswer(f, ok !== false)) }
  // Wer einen bewerteten Schritt ohne Antwort überspringt, bekommt ihn ebenfalls nochmal.
  const advance = () => {
    const skipped = !noGate && !solved
    setFlow(f => chapterFlowAdvance(skipped ? chapterFlowAnswer(f, false) : f, total))
    setSolved(false)
  }

  let content
  if (finished) {
    content = (
      <div style={{ textAlign: 'center', padding: '8px 0' }}>
        <Emoji name="party" size={72} />
        <h2 style={{ fontSize: 22, fontFamily: JP, color: C.matcha, margin: '10px 0 8px' }}>Kapitel geschafft!</h2>
        <p style={{ lineHeight: 1.6 }}>„{chapter.title}" – du hast das Gelernte angewendet und die Geschichte erlebt.</p>
        {!alreadyDone && (
          <p style={{ marginTop: 10, fontWeight: 700, color: C.shu }}>+{XP_PER_CHAPTER} XP</p>
        )}
        <p style={{ fontSize: 13, color: C.textMuted, marginTop: 8 }}>
          Die neuen Wörter wandern in deinen Wiederholungsplan – jede Übung hebt die Sterne dieses Kapitels. ⭐
        </p>
      </div>
    )
  } else if (cur.kind === 'story') {
    const toks = cur.tokens || STORY_TOKENS[cur.jp]
    content = (
      <div style={{ textAlign: 'center', padding: '8px 0' }}>
        <Emoji name={cur.emoji} size={80} />
        {cur.jp && (
          <div style={{ marginTop: 16 }}>
            {toks ? <StoryLine tokens={toks} tr={cur.tr} /> : (
              <>
                <div style={{ fontSize: 24, fontFamily: JP, lineHeight: 2.1, color: C.sumi }}>
                  {renderFuri(cur.jp)}
                  <button onClick={() => speak(furiPlain(cur.jp))} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, marginLeft: 6, verticalAlign: 'middle' }}>🔊</button>
                </div>
                {cur.tr && <div style={{ fontSize: 15, color: C.indigo, marginTop: 6 }}>„{cur.tr}"</div>}
              </>
            )}
          </div>
        )}
        {cur.text && <p style={{ fontSize: cur.jp ? 13 : 16, color: cur.jp ? C.textMuted : C.sumi, lineHeight: 1.6, marginTop: cur.jp ? 12 : 16 }}>{cur.text}</p>}
      </div>
    )
  } else if (cur.kind === 'intro') {
    content = <IntroStep key={stepKey} step={cur} />
  } else if (cur.kind === 'trace') {
    content = <TraceStep key={stepKey} step={cur} />
  } else if (cur.kind === 'build') {
    content = <BuildStep key={stepKey} step={cur} typed={shouldTypeSentence(cur.answer.join(''), userProg)} onSolved={onSolved} />
  } else {
    content = <ChoiceStep key={stepKey} step={cur} onSolved={onSolved} />
  }
  // Im Nochmal-Block: kurzer Hinweis über dem Schritt.
  if (inRetry && !finished) {
    content = (
      <>
        <div data-testid="chapter-retry" style={{ background: `${C.shu}0E`, border: `1px solid ${C.shu}33`, borderRadius: 12, padding: '10px 14px', marginBottom: 16, fontSize: 13, color: C.sumi, lineHeight: 1.5 }}>
          🔁 <b>Nochmal ({flow.pos + 1}/{flow.retry.length}):</b> Das hat vorhin noch nicht geklappt – probier es gleich noch einmal.
        </div>
        {content}
      </>
    )
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: C.washi, display: 'flex', flexDirection: 'column', zIndex: 100 }}>
      <div style={{ padding: '12px 16px', background: '#fff', borderBottom: `1px solid ${C.washiDark}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: C.textMuted }}>✕</button>
          <div style={{ flex: 1, height: 6, background: C.washiDark, borderRadius: 3, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${progress}%`, background: C.shu, borderRadius: 3, transition: 'width 0.3s' }} />
          </div>
          <span style={{ fontSize: 12, color: C.textMuted }}>📖 {chapter.title}</span>
        </div>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: 20 }}>{content}</div>

      <div style={{ padding: '16px 20px', background: '#fff', borderTop: `1px solid ${C.washiDark}` }}>
        {finished ? (
          <Btn onClick={onComplete} style={{ width: '100%' }}>Abschließen ✓</Btn>
        ) : (
          <Btn onClick={advance} style={{ width: '100%', opacity: canContinue ? 1 : 0.5 }} variant={canContinue ? 'primary' : 'ghost'}>
            {noGate ? 'Weiter →' : (isLastStep ? 'Kapitel abschließen →' : 'Weiter →')}
          </Btn>
        )}
      </div>
    </div>
  )
}


// Karten-Übung („Kurz üben“): fragt den Kenntnisstand einer Kartenliste ab
// (Karteikarten mit Selbstbewertung wie im SRS) – die Vokabeln eines Kapitels oder
// die Karten einer anderen erledigten Station (Wortblock, Kana-Lektion; Auswahl in
// lib/reviewPlan.js: nodeCardKeys). Kapitel-Sonderfälle: Beim ersten Mal werden die
// Kapitel-Wörter als neue Karten in den Wiederholungsplan aufgenommen (scheduleNew,
// idempotent), und nachträglich ergänzte Wörter bekommen ihre Einführung.
// WICHTIG wie im Üben-Tab: nur FÄLLIGE Karten verschieben den Wiederholungsplan
// (hooks/useReview.js, Schnappschuss beim Start). Sonst ließe sich das Intervall (und
// damit die Kapitel-Sterne) am selben Tag durch mehrfaches Durchspielen hochpumpen –
// Sterne sollen messen, wie lange Wissen HÄLT, nicht wie oft geklickt wurde. Außerhalb
// eines Kapitels legt die Übung keine neuen Plan-Einträge an (Karte ohne Eintrag → nur
// üben). Karteikarte: components/Flashcard.jsx (Richtung nach lib/srs.js: cardDirection,
// Merkhilfe auf der Rückseite). Abschluss: der nächste Schritt (<JourneyNext>), aber nie
// noch einmal dieselbe Kapitel-Übung.
// Abschluss-Satz der Karten-Übung: nur behaupten, was wirklich passiert ist.
export function practiceResult(moved, isChapter) {
  if (moved <= 0) return 'Nichts war fällig – dein Wiederholungsplan bleibt, wie er ist.'
  const n = moved === 1 ? '1 fällige Karte ist' : `${moved} fällige Karten sind`
  return `${n} in deinem Wiederholungsplan weitergerückt.${isChapter ? ' Das zählt für die Sterne dieses Kapitels.' : ''}`
}

function CardPractice({ keys: cardKeys, title, chapter = null, onClose }) {
  const { progress, awardXp, scheduleNew } = useContext(ProgressCtx)
  // Kapitel: die Vokabeln und dazu die Satzkarten des Kapitels, die schon im Plan stehen
  // (eingeplant werden Satzkarten nur gestaffelt über TabiApp.jsx, nie hier).
  const keys = useMemo(() => {
    if (!chapter) return cardKeys || []
    const srs = progress.srs || {}
    return [...chapterSrsKeys(chapter), ...nodeCardKeys({ type: 'chapter', id: chapter.id }).filter(k => isSentenceKey(k) && srs[k]?.due != null)]
  }, [chapter, cardKeys]) // eslint-disable-line
  const deck = useMemo(() => shuffled(keys), [keys])
  const [idx, setIdx] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [correct, setCorrect] = useState(0)
  // Fällig beim Start: Eintrag fällig – bzw. im Kapitel auch ohne Eintrag (das sind die
  // neuen Wörter mit Einführung, die gar nicht bewertet werden). moved = so viele fällige
  // Karten hat diese Übung im Plan bewegt.
  const { rate: moveCard, moved } = useReview(() => {
    const srs = progress.srs || {}
    return keys.filter(k => isDue(srs[k]) && (srs[k] || chapter))
  })

  // Wörter, die dieser Spieler noch NIE gesehen hat (kein SRS-Eintrag) – etwa
  // weil ein Kapitel nachträglich neue Vokabeln bekam, nachdem es schon
  // abgeschlossen war. Snapshot VOR dem scheduleNew unten (sonst wäre die Menge
  // sofort leer) – für diese Wörter zeigen wir die echte Einführung, statt sie
  // ungelernt in die Selbsteinschätzung zu werfen.
  const newWords = useMemo(() => new Set(chapter ? newChapterWords(chapter, progress) : []), []) // eslint-disable-line

  // Kapitel-Vokabeln als SRS-Karten anlegen (falls noch nicht geplant).
  useEffect(() => { if (chapter) { const words = chapterSrsKeys(chapter); if (words.length) scheduleNew(words) } }, []) // eslint-disable-line

  const finished = idx >= deck.length
  const item = deck[idx]
  const info = item ? srsItemInfo(item, progress.extraPhrases) : null
  const introStep = chapter && item && newWords.has(item) ? chapter.steps.find(s => s.kind === 'intro' && s.jp === item) : null

  const rate = (q) => {
    moveCard(item, q)
    if (q >= 3) { awardXp(XP_PER_CARD); setCorrect(c => c + 1) }
    setFlipped(false)
    setIdx(i => i + 1)
  }
  const next = () => { setFlipped(false); setIdx(i => i + 1) }

  return (
    <div style={{ position: 'fixed', inset: 0, background: C.washi, display: 'flex', flexDirection: 'column', zIndex: 100 }}>
      <div style={{ padding: '12px 16px', background: '#fff', borderBottom: `1px solid ${C.washiDark}`, display: 'flex', alignItems: 'center', gap: 10 }}>
        <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: C.textMuted }}>✕</button>
        <div style={{ flex: 1, height: 6, background: C.washiDark, borderRadius: 3, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${Math.round((Math.min(idx, deck.length) / Math.max(1, deck.length)) * 100)}%`, background: C.shu, borderRadius: 3, transition: 'width 0.3s' }} />
        </div>
        <span style={{ fontSize: 12, color: C.textMuted }}>🎯 {title || chapter?.title}</span>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: 20 }}>
        {keys.length === 0 ? (
          <div style={{ textAlign: 'center', color: C.textMuted, marginTop: 40 }}>
            <div style={{ fontSize: 44, marginBottom: 12 }}>🎯</div>
            <p style={{ lineHeight: 1.6 }}>{chapter ? 'Dieses Kapitel führt keine eigenen Vokabeln ein.' : 'Diese Station hat keine Karten zum Üben.'}</p>
          </div>
        ) : finished ? (
          <div style={{ textAlign: 'center', padding: '8px 0' }}>
            <Emoji name="party" size={72} />
            <h2 style={{ fontSize: 22, fontFamily: JP, color: C.matcha, margin: '10px 0 8px' }}>Geschafft!</h2>
            <p style={{ lineHeight: 1.6 }}>{correct} / {deck.length} sicher gewusst. {practiceResult(moved, !!chapter)}</p>
          </div>
        ) : introStep ? (
          <>
            <p style={{ textAlign: 'center', color: C.indigo, fontSize: 13, fontWeight: 600, marginBottom: 12 }}>
              Karte {idx + 1} / {deck.length} · 🆕 Neu für dich – dieses Wort kam später zum Kapitel dazu
            </p>
            <IntroStep step={introStep} />
          </>
        ) : (
          <>
            <p style={{ textAlign: 'center', color: C.textMuted, fontSize: 13, marginBottom: 12 }}>Karte {idx + 1} / {deck.length} · Wie gut kennst du {info.isSentence ? 'diesen Satz' : info.isWord ? 'dieses Wort' : 'dieses Zeichen'}?</p>
            <Flashcard key={idx} itemKey={item} direction={cardDirection(item, (progress.srs || {})[item], { extraPhrases: progress.extraPhrases })}
              extraPhrases={progress.extraPhrases} flipped={flipped} onFlip={() => setFlipped(true)} onRate={rate} />
          </>
        )}
      </div>

      {(finished || keys.length === 0) ? (
        <div style={{ padding: '16px 20px', background: '#fff', borderTop: `1px solid ${C.washiDark}` }}>
          <JourneyNext onClose={onClose} closeLabel="Fertig ✓"
            skip={a => a.action === 'practice' && !!chapter && a.chapterId === chapter.id} />
        </div>
      ) : introStep ? (
        <div style={{ padding: '16px 20px', background: '#fff', borderTop: `1px solid ${C.washiDark}` }}>
          <Btn onClick={next} style={{ width: '100%' }}>Weiter →</Btn>
        </div>
      ) : null}
    </div>
  )
}

// Das Reise-Tagebuch: alle bisher freigeschalteten Kapitel der Reise am Stück.
// Erzählt die Geschichte aus den abgeschlossenen Kapiteln (c1–c6) nach – also
// genau das, was man unterwegs erlebt hat, samt der dort gelernten Sätze.
function StoryJournal({ progress, onClose }) {
  const beats = []
  PATH.forEach(n => {
    if (n.type !== 'chapter' || !isNodeDone(n, progress)) return
    const c = CHAPTER_BY_ID[n.id]
    if (!c) return
    const story = c.steps.filter(s => s.kind === 'story')
    if (story.length) beats.push({ id: c.id, title: c.title, story })
  })

  return (
    <div style={{ position: 'fixed', inset: 0, background: C.washi, display: 'flex', flexDirection: 'column', zIndex: 100 }}>
      <div style={{ padding: '12px 16px', background: '#fff', borderBottom: `1px solid ${C.washiDark}`, display: 'flex', alignItems: 'center', gap: 10 }}>
        <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: C.textMuted }}>✕</button>
        <h3 style={{ fontSize: 15, fontFamily: JP, color: C.indigo }}>📖 Deine Geschichte</h3>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: 20 }}>
        {beats.length === 0 ? (
          <div style={{ textAlign: 'center', color: C.textMuted, marginTop: 40 }}>
            <div style={{ fontSize: 44, marginBottom: 12 }}>📖</div>
            <p style={{ lineHeight: 1.6 }}>Noch keine Kapitel. Schließe ein Kapitel auf deiner Reise ab – dann erzählt sich deine Geschichte hier Stück für Stück weiter.</p>
          </div>
        ) : beats.map((b, i) => (
          <div key={b.id} style={{ marginBottom: 22 }}>
            <div style={{ fontSize: 11, color: C.shu, fontWeight: 700, letterSpacing: 1, marginBottom: 6 }}>KAPITEL {i + 1}</div>
            <h4 style={{ fontSize: 16, fontFamily: JP, color: C.indigo, margin: '0 0 10px' }}>{b.title}</h4>
            {b.story.map((s, j) => (
              <div key={j} style={{ marginBottom: 12 }}>
                {s.jp && (
                  <div style={{ background: `${C.indigo}0D`, borderRadius: 8, padding: 10, marginBottom: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 20, fontFamily: JP, color: C.sumi, lineHeight: 1.9 }}>{renderFuri(s.jp)}</span>
                    <button onClick={() => speak(furiPlain(s.jp))} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, flexShrink: 0 }}>🔊</button>
                  </div>
                )}
                {s.text && <p style={{ fontSize: 15, color: C.sumi, lineHeight: 1.7, margin: 0 }}>{s.text}</p>}
              </div>
            ))}
            {i < beats.length - 1 && <div style={{ height: 1, background: C.washiDark, marginTop: 16 }} />}
          </div>
        ))}
      </div>
    </div>
  )
}

// Übung für eine Station: Kapitel mit ihren Sonderfällen, sonst die Karteikarten.
const chapterPractice = chapter => (chapter ? { chapter, title: chapter.title } : null)

// initialAction (optional, einmalig): eine Aktion aus lib/today.js: nextAction, die ein
// Abschluss-Bildschirm (<NextStep>) hierher geschickt hat – sie läuft wie der Klick im
// Heute-Kopf; ein offenes Overlay schließt sich vorher. onConsumeInitial verbraucht sie
// (Muster wie UebenScreen initialMode).
export default function ReiseScreen({ onReview, onComebackCards, initialAction, onConsumeInitial }) {
  const { progress, settings, completeLesson, completeWordBlock, completeGrammar, completeChapter, completeDialog, completeTalk, bumpChapterStars, scheduleNew, finishComeback, saveQuickTest, markComebackStep } = useContext(ProgressCtx)
  // WICHTIG: Alle Hooks stehen VOR dem ersten frühen return (Overlays weiter unten).
  // Ein Hook dahinter ändert beim Öffnen/Schließen eines Overlays die Hook-Reihenfolge
  // → React stürzt ab (weiße Seite, vgl. ErrorBoundary.jsx).
  const [active, setActive] = useState(null)
  const [showStory, setShowStory] = useState(false)
  const [sheet, setSheet] = useState(null)        // angetippte, bereits erledigte Station
  const [practice, setPractice] = useState(null)  // laufende Karten-Übung { title, keys | chapter }
  const [talk, setTalk] = useState(null)          // laufendes freies Gespräch (aus dem Heute-Kopf)
  const currentRef = useRef(null)
  const [currentEl, setCurrentEl] = useState(null) // Element der current-Station (für „Zu meiner Station“)
  const [currentOff, setCurrentOff] = useState(false) // current-Station gerade außer Sicht
  const wrapRef = useRef(null)
  const mapRef = useRef(null)
  const [mapW, setMapW] = useState(400) // gemessene Kartenbreite: Kulisse wird 1:1 gezeichnet
  // Stabiler Callback-Ref: merkt das current-Element für Auto-Scroll und Beobachter.
  const setCurrent = useCallback(el => { currentRef.current = el; setCurrentEl(el) }, [])

  // ─ Wiedereinstieg nach einer Pause (lib/comeback.js) ─
  const cb = comebackState(progress)
  const [cbMemo, setCbMemo] = useState(() => readMemo(cb.at))
  useEffect(() => { setCbMemo(readMemo(cb.at)) }, [cb.at])
  const markStep = step => {
    setCbMemo(m => { const next = { ...m, [step]: true }; writeMemo(cb.at, next); return next })
    markComebackStep?.(cb.at, step)
  }
  const [cbOverlay, setCbOverlay] = useState(null) // 'test' | 'recap' | 'scene'
  const [testTasks, setTestTasks] = useState(null)

  // Nachzügler-Planung für Grammatik: Themen, die vor der Einführung der
  // Grammatik-Karten gelernt wurden, haben noch keinen Wiederholungs-Eintrag.
  // Ohne das hier wären sie alle auf einen Schlag „fällig" – scheduleNew ist
  // idempotent und verteilt sie gestaffelt über die nächsten Tage.
  useEffect(() => {
    const keys = grammarKeys(progress)
    if (keys.length) scheduleNew(keys)
  }, [progress.completedGrammar?.length]) // eslint-disable-line

  // Sterne-Höchststand mit dem aktuellen Kenntnisstand abgleichen. Läuft beim
  // Öffnen der Reise und nach jeder Übung (auch im Üben-Tab, da progress.srs sich
  // ändert) – so heben Übungen die Sterne, ohne dass sie je wieder sinken.
  useEffect(() => {
    bumpChapterStars(computeAllChapterStars(progress))
  }, [progress.srs, progress.completedChapters, progress.chapterStars]) // eslint-disable-line

  // KEIN Parallax mehr: der Hintergrund steht 1:1 zur Spur. Mit den klar
  // unterscheidbaren Landschaften je Welt würde ein Scroll-Versatz die Kulisse
  // sichtbar gegen ihre Welt verschieben (Hochhäuser neben dem Tempelgarten).
  // Nach einer Pause bleibt die Ansicht oben: Dort steht die Willkommens-Karte, die
  // Rückkehr ist die empfohlene Aktion. „Zu meiner Station“ führt jederzeit zur Station.
  useEffect(() => {
    if (cb.pending) return
    try { currentRef.current?.scrollIntoView({ block: 'center' }) } catch (e) { /* egal */ }
  }, []) // eslint-disable-line

  // Kartenbreite messen (auch nach dem Schließen eines Vollbild-Overlays, dann ist die
  // Karte neu eingehängt). Die Kulisse wird in genau dieser Breite gezeichnet statt einer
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
  }, [active, practice, talk, cbOverlay])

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

  // Kommt die App aus dem Hintergrund zurück (z. B. die offene PWA am nächsten Morgen),
  // neu zeichnen: Heute-Kopf und Wiedereinstieg hängen vom Datum ab, nicht nur vom Lernstand.
  const [, setWake] = useState(0)
  useEffect(() => {
    if (typeof document === 'undefined') return
    const onVisible = () => { if (document.visibilityState === 'visible') setWake(w => w + 1) }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  // Die EINE Aktion des Heute-Kopfs (lib/today.js). Freies Gespräch nur mit eigenem KI-Key.
  // Bewusst ohne useMemo (wie cb oben): nextAction hängt über das Datum auch von der Uhr
  // ab (Tagesregel, Fälligkeiten, Rückkehr) und ist billig genug für jeden Render.
  const aiReady = hasApiKey()
  const act = nextAction(progress, settings, { aiReady })
  // Knopf des Heute-Kopfs ausführen (Primär- wie Zweitknopf). 'rest'/'comeback' haben kein Ziel.
  const runAction = a => {
    if (!a) return
    if (a.action === 'review') onReview?.()
    else if (a.action === 'next' && a.node) setActive(a.node)
    else if (a.action === 'practice' && a.chapterId) setPractice(chapterPractice(CHAPTER_BY_ID[a.chapterId]))
    else if (a.action === 'talk' && a.talk) setTalk(a.talk)
  }
  // Aktion aus einem Abschluss (NavCtx.go in TabiApp): erst alle Overlays schließen, dann
  // ausführen wie im Heute-Kopf ('comeback' hat kein Ziel – die Willkommens-Karte steht
  // dann oben auf der Reise).
  useEffect(() => {
    if (!initialAction) return
    setActive(null); setPractice(null); setTalk(null); setSheet(null); setCbOverlay(null); setShowStory(false)
    runAction(initialAction)
    onConsumeInitial?.()
  }, [initialAction]) // eslint-disable-line
  const toCurrent = () => {
    try { currentRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }) } catch (e) { /* egal */ }
  }

  // Nur Pflicht-Stationen zählen (optionale Talk-Knoten nicht – sie blockieren nichts;
  // erlassene Nachhol-Stationen wie hx1 erst, wenn sie erledigt sind: requiredTally).
  const { done: doneCount, total: requiredTotal } = requiredTally(PATH, progress)

  // Ablauf-Schritte, die es für diesen Lernstand gibt, und der nächste offene.
  // Die Karten gelten als erledigt, sobald das offene Deck des Ablaufs leer ist
  // (comebackOpenDeck: Kartenzahl und Kana-Grenze zählen über den ganzen Ablauf).
  // Der Kurz-Test gilt auch nach einem App-Neustart als erledigt (etappeStatusAt).
  // Gepuffert: solange der Ablauf offen ist, liefe das sonst bei jedem Render.
  const cbData = useMemo(() => {
    if (!cb.pending) return null
    const beats = recapBeats(progress)
    const lastScene = lastMasteredScene(progress)
    const hasTest = cb.stage === 'lang' && buildQuickTest(progress, { rng: () => 0 }).length > 0
    return {
      beats, lastScene,
      steps: comebackSteps(cb.stage, { hasRecap: beats.length > 0, hasScene: !!lastScene, hasTest }),
      cardsOpen: comebackOpenDeck(progress, cb).length,
      testDone: quickTestDone(progress, cb.at),
      refresh: refreshWorlds(progress),
    }
  }, [progress, cb.pending, cb.at, cb.stage, cb.cards]) // eslint-disable-line
  const beats = cbData?.beats || []
  const lastScene = cbData?.lastScene || null
  const cbSteps = cbData?.steps || []
  const cardsOpen = cbData?.cardsOpen || 0
  const cbDone = { ...comebackMemoSteps(progress, cb.at), ...cbMemo, test: !!cbMemo.test || !!cbData?.testDone, cards: cardsOpen === 0 }
  const cbStep = cb.pending ? nextComebackStep(cbSteps, cbDone) : null

  // ─ Szene des Ablaufs: die zuletzt gemeisterte noch einmal, bevorzugt gesprochen
  //   (ohne Spracherkennung wie gewohnt antippen), ohne Abschluss-Bonus. Hilfe-Stufe wie
  //   beim letzten Mal bzw. nach langer Pause eine leichter – nicht schwerer. Der Schritt
  //   gilt am Ende jeder Runde als erledigt, auch unter 2/3 („Fast!“): Der Ablauf geht
  //   weiter, gebucht wird ohnehin nichts (alreadyDone). ─
  if (cbOverlay === 'scene' && lastScene) {
    return (
      <DialogPlay node={lastScene} alreadyDone preferSpeak onComplete={() => {}} backLabel="Zurück zum Wiedereinstieg →"
        scaffoldOverride={comebackSceneScaffold(cb.stage, lastScene.scaffold)}
        onFinish={() => markStep('scene')} onClose={() => setCbOverlay(null)} />
    )
  }

  // ─ Aktive Lektion als Vollbild-Overlay (nutzt bestehende Komponenten) ─
  if (active) {
    const close = () => setActive(null)
    if (active.type === 'kana') {
      const lesson = KANA_LESSON_BY_ID[active.id]
      // hx1 bringt keine neuen Zeichen: XP nach den gelesenen Wörtern, keine Kana-Statistik.
      const xp = (lesson.kana.length || lesson.words?.length || 0) * XP_PER_KANA
      return (
        <LessonPlayer lesson={lesson} onClose={close}
          onComplete={() => {
            if (!(progress.completedLessons || []).includes(active.id)) completeLesson(active.id, xp, { kana: lesson.kana.length })
            close()
          }} />
      )
    }
    if (active.type === 'word') {
      const block = WORD_BLOCKS.find(b => b.id === active.id)
      return (
        <BlockCourse block={block} onClose={close}
          onComplete={() => {
            if (!(progress.completedWordBlocks || []).includes(active.id)) completeWordBlock(active.id, block.words.length * XP_PER_WORD, { words: block.words.length })
            close()
          }} />
      )
    }
    if (active.type === 'grammar') {
      const topic = GRAMMAR.find(t => t.id === active.id)
      const already = (progress.completedGrammar || []).includes(active.id)
      return (
        <GrammarLesson topic={topic} alreadyDone={already} onClose={close}
          onDone={() => { if (!already) { completeGrammar(active.id, XP_PER_GRAMMAR); scheduleNew([grammarKey(active.id)]) } close() }} />
      )
    }
    if (active.type === 'chapter') {
      const chapter = CHAPTER_BY_ID[active.id]
      const already = (progress.completedChapters || []).includes(active.id)
      return (
        <ChapterPlayer chapter={chapter} alreadyDone={already} onClose={close}
          onComplete={() => {
            // Beim Durchspielen wurden ALLE Kapitel-Wörter eingeführt (auch bei
            // einem Replay) → direkt in den Wiederholungsplan aufnehmen, damit
            // sie in Üben-Tab und fällig-Zähler auftauchen (idempotent).
            scheduleNew(chapterSrsKeys(chapter))
            if (!already) completeChapter(active.id, XP_PER_CHAPTER, { chapters: 1, words: chapterSrsKeys(chapter).length })
            close()
          }} />
      )
    }
    if (active.type === 'dialog') {
      const node = DIALOGS.find(d => d.id === active.id)
      const already = (progress.completedDialogs || []).includes(active.id)
      // Wie im Üben-Tab (Situationen): Ist das freie Gespräch zu dieser Szene spielbar,
      // bietet der Abschluss es als nächste Stufe an (DialogPlay zeigt es nur nach einer
      // gemeisterten Runde – dann ist talkGate offen). Ohne Key bleibt der Knopf weg; der
      // Talk-Knoten auf der Karte erklärt, was fehlt.
      const follow = talkForScene(active.id)
      return (
        <DialogPlay node={node} alreadyDone={already} onClose={close} backLabel="Zurück zur Reise →"
          onComplete={() => completeDialog(active.id, XP_PER_DIALOG)}
          onFreeTalk={follow && aiReady ? () => { setActive(null); setTalk(follow) } : undefined} />
      )
    }
  }

  // ─ Freies Gespräch (Heute-Kopf „Frei sprechen“, Talk-Knoten bzw. Anschluss an eine Szene) ─
  if (talk) {
    return <TalkPlay talk={talk} alreadyDone={(progress.completedTalks || []).includes(talk.id)}
      onComplete={() => completeTalk(talk.id, XP_PER_TALK)}
      onClose={() => setTalk(null)} />
  }

  // ─ Karten-Übung („Kurz üben“) als Vollbild-Overlay ─
  if (practice) {
    return <CardPractice {...practice} onClose={() => setPractice(null)} />
  }

  // ─ Layout der Karte berechnen ─
  // Zustände (done/current/open/locked …) und Geometrie kommen als reine Funktionen aus
  // lib/path.js. Der Gipfel (goal) leuchtet, sobald alles VOR ihm geschafft ist.
  const R = LAYOUT.R
  const states = stationStates(PATH, progress)
  // Talk-Knoten zeichnen sich gesperrt, solange ihre Szene noch nicht erreicht ist.
  const { laid, headers, bands, trackH } = layoutMap(PATH, mapStates(PATH, states))
  const road = roadPath(laid.map(n => [n.x, n.y]))
  const goal = laid.find(n => n.node.type === 'goal')
  const current = laid.find(n => n.state === 'current')   // nächste offene Station

  // Sterne für Ziel-Knoten (z. B. Gipfel): gerundeter Schnitt der Kapitel-Sterne im
  // Pfad-Abschnitt bis zu diesem Ziel – spiegelt, wie gut die Reise bis dahin sitzt.
  const goalStarsById = goalStars(PATH, id => chapterStarsShown(CHAPTER_BY_ID[id], progress))

  // Kulisse je Welt-Band: das `theme` steht direkt am Welt-Eintrag in data/path.js.
  const backdropH = trackH
  const backdrop = buildBackdrop(bands.map((b, i) => ({
    ...b,
    top: i === 0 ? 0 : b.top,
    bottom: i === bands.length - 1 ? backdropH : b.bottom,
  })), mapW)

  return (
    <div ref={wrapRef} style={{ paddingBottom: 8 }}>
      {showStory && <StoryJournal progress={progress} onClose={() => setShowStory(false)} />}
      {cbOverlay === 'recap' && (
        <StoryRecap beats={beats} onClose={() => setCbOverlay(null)}
          onDone={() => { markStep('recap'); setCbOverlay(null) }} />
      )}
      {cbOverlay === 'test' && testTasks && (
        <QuickTest tasks={testTasks}
          onClose={() => { markStep('test'); setCbOverlay(null) }}
          onDone={results => {
            const scores = scoreQuickTest(testTasks, results)
            const strong = scores.filter(x => x.status === 'sicher').map(x => x.key)
            saveQuickTest(etappeStatusPatch(scores), strongWorldDueKeys(progress, strong))
            markStep('test'); setCbOverlay(null)
          }} />
      )}
      {sheet && (
        <StationSheet node={sheet} progress={progress} aiReady={aiReady}
          onReplay={() => {
            if (sheet.type === 'talk') { if (TALK_BY_ID[sheet.id]) setTalk(TALK_BY_ID[sheet.id]) } else setActive(sheet)
            setSheet(null)
          }}
          onPractice={() => {
            setPractice(sheet.type === 'chapter'
              ? chapterPractice(CHAPTER_BY_ID[sheet.id])
              : { title: pathNodeMeta(sheet).label, keys: stationCardSummary(sheet, progress).keys })
            setSheet(null)
          }}
          onClose={() => setSheet(null)} />
      )}

      {/* Nach einer Pause: Willkommens-Karte statt Heute-Kopf (keine Fällig-Gesamtzahl),
          darunter „Weiter“ als zurückgenommener Zweitknopf – nie gesperrt. Sonst der
          klebende, einzeilige Heute-Kopf mit EINER Aktion (lib/today.js: nextAction). */}
      {cb.pending ? (
        <div style={{ padding: '12px 12px 0', position: 'relative', zIndex: 1 }}>
          <WelcomeBack state={cb} steps={cbSteps} step={cbStep} doneSteps={cbDone} scene={lastScene}
            cardsOpen={cardsOpen}
            backlogCount={cbStep === 'finish' ? backlogKeys(progress).length : 0}
            refresh={cbData?.refresh || []}
            onTest={() => { setTestTasks(buildQuickTest(progress)); setCbOverlay('test') }}
            onSkipTest={() => markStep('test')}
            onRecap={() => setCbOverlay('recap')}
            onCards={onComebackCards}
            onScene={() => setCbOverlay('scene')}
            onSkipScene={() => markStep('scene')}
            onFinish={() => finishComeback(backlogKeys(progress))}
            onPractice={id => setPractice(chapterPractice(CHAPTER_BY_ID[id]))} />
          {act.current && (
            <Btn onClick={() => setActive(act.current)} variant="ghost" style={{ width: '100%', marginBottom: 4 }}>
              Weiter: {pathNodeMeta(act.current).label} →
            </Btn>
          )}
        </div>
      ) : (
        <TodayBar action={act} onPrimary={runAction} onSecondary={runAction} />
      )}
      {/* Aktive Tage dieser Woche stehen nur in Mein Japanisch → Statistik (Stufe 4:
          Level und Streak-Ersatz je nur an einer Stelle). */}
      <TodayInfo doneCount={doneCount} total={requiredTotal} onStory={() => setShowStory(true)} />

      {/* Karte */}
      <div ref={mapRef} style={{ position: 'relative', width: '100%', height: trackH, overflow: 'hidden' }}>
        {/* Durchgängige Kulisse, 1:1 zur Spur (kein Versatz, keine Streckung; bis zur
            ersten Messung schneidet 'slice' zu statt zu verzerren) */}
        <div aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: backdropH, zIndex: 0 }}>
          <svg width="100%" height={backdropH} viewBox={`0 0 ${mapW} ${backdropH}`} preserveAspectRatio="xMidYMin slice" style={{ display: 'block' }}>
            {backdrop}
          </svg>
        </div>

        {/* Fuji hinter dem Gipfel */}
        {goal && (
          <svg width="180" height="120" viewBox="0 0 180 120" style={{ position: 'absolute', left: '50%', top: goal.y - 96, transform: 'translateX(-50%)', opacity: 0.95, zIndex: 1 }} aria-hidden="true">
            <polygon points="40,110 90,18 140,110" fill="#B7C4D0" />
            <polygon points="72,46 90,18 108,46 98,52 90,44 82,52" fill="#F4F2EC" />
          </svg>
        )}

        {/* zentrierte Spur mit Weg + Stationen */}
        <div style={{ position: 'relative', zIndex: 1, width: 320, margin: '0 auto', height: trackH }}>
          <svg width="320" height={trackH} viewBox={`0 0 320 ${trackH}`} style={{ position: 'absolute', left: 0, top: 0 }} aria-hidden="true">
            {laid[0] && sceneTorii(258, laid[0].y - 30, 0.72, 'torii')}
            <path d={road} fill="none" stroke="#D7CEB6" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
            <path d={road} fill="none" stroke="#EFEBE0" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            <path d={road} fill="none" stroke="#C2B894" strokeWidth="2" strokeDasharray="1 9" strokeLinecap="round" />
          </svg>

          {/* Welten-Überschriften */}
          {headers.map((h, i) => (
            <div key={i} style={{ position: 'absolute', left: 0, right: 0, top: h.y, textAlign: 'center' }}>
              <span style={{ display: 'inline-block', background: '#fff', border: `1px solid ${C.washiDark}`, borderRadius: 16, padding: '4px 14px' }}>
                <span style={{ fontFamily: JP, fontSize: 14, color: C.indigo, marginRight: 6 }}>{h.world}</span>
                <span style={{ fontSize: 11, color: C.textMuted }}>{h.sub}</span>
              </span>
            </div>
          ))}

          {/* Stationen */}
          {laid.map((n, i) => {
            const meta = pathNodeMeta(n.node)
            const [bg, edge] = STATE_PALETTE[n.state]
            const locked = !PLAYABLE_STATES.has(n.state)
            const catchUp = n.state === 'open' || n.state === 'waived' // nachholbar, sperrt nichts
            const isGoal = n.node.type === 'goal'
            // Freies Gespräch: kleiner, gestrichelt, „optional“ – sperrt nie etwas.
            const isTalk = n.node.type === 'talk'
            const Rr = isGoal ? 34 : isTalk ? 22 : R
            // Erledigte Stationen öffnen immer das StationSheet (Stand · Kurz üben ·
            // Nochmal erleben); alles andere Spielbare startet direkt. Die current-Station
            // ist immer direkt spielbar (keine Kapitel-Bremse mehr).
            const doneChapter = n.node.type === 'chapter' && n.state === 'done'
            const goalDone = n.node.type === 'goal' && n.state === 'done'
            const stars = doneChapter ? chapterStarsShown(CHAPTER_BY_ID[n.node.id], progress)
              : goalDone ? (goalStarsById[n.node.id] || 0) : 0
            const onTap = () => {
              if (locked || isGoal) return
              if (n.state === 'done') { setSheet(n.node); return }
              // Talk-Knoten: direkt ins Gespräch, wenn die Szene gemeistert und ein Key da
              // ist – sonst erklärt das Sheet, was noch fehlt.
              if (isTalk) {
                const t = TALK_BY_ID[n.node.id]
                if (t && aiReady && talkGate(t, progress).open) setTalk(t)
                else setSheet(n.node)
                return
              }
              setActive(n.node)
            }
            return (
              <div key={i} ref={n.state === 'current' ? setCurrent : null}
                style={{ position: 'absolute', left: n.x, top: n.y, transform: 'translate(-50%,-50%)', width: 2 * Rr + 64, textAlign: 'center' }}>
                <button onClick={onTap} disabled={locked || isGoal}
                  style={{
                    position: 'relative', width: 2 * Rr, height: 2 * Rr, borderRadius: '50%',
                    background: bg, border: `${isTalk ? 2 : 3}px ${isTalk && n.state !== 'done' ? 'dashed' : 'solid'} ${edge}`, cursor: locked || isGoal ? 'default' : 'pointer',
                    boxShadow: n.state === 'current' ? `0 0 0 6px ${C.shu}28` : 'none',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0,
                  }}>
                  <span style={{ fontFamily: JP, fontSize: isGoal ? 30 : isTalk ? 18 : 24, color: locked ? C.textMuted : catchUp ? C.sumi : '#fff', lineHeight: 1 }}>
                    {locked ? '🔒' : meta.face}
                  </span>
                  {n.state === 'done' && (
                    <span style={{ position: 'absolute', top: -4, right: -4, width: 20, height: 20, borderRadius: '50%', background: '#E8B84B', color: '#7A5A14', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✓</span>
                  )}
                </button>
                <div style={{ marginTop: 4 }}>
                  <span style={{ display: 'inline-block', background: 'rgba(239,235,224,0.85)', borderRadius: 8, padding: '1px 6px', fontSize: 11, color: C.sumi, maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {meta.label}
                  </span>
                </div>
                {(doneChapter || goalDone) && (
                  <div style={{ marginTop: 3 }}>
                    <span style={{ display: 'inline-block', background: 'rgba(239,235,224,0.85)', borderRadius: 8, padding: '1px 5px' }}>
                      <Stars count={stars} size={11} />
                    </span>
                  </div>
                )}
                {catchUp && (
                  <div style={{ marginTop: 2 }}>
                    {isTalk ? (
                      <span data-talk-node={n.node.id} style={{ background: 'rgba(239,235,224,0.85)', color: C.textMuted, border: `1px dashed ${C.textMuted}`, fontSize: 9, fontWeight: 700, padding: '1px 8px', borderRadius: 10 }}>
                        OPTIONAL
                      </span>
                    ) : (
                      <span style={{ background: '#C9A040', color: '#fff', fontSize: 9, fontWeight: 700, padding: '2px 9px', borderRadius: 10 }}>
                        {n.state === 'waived' ? 'STEMPEL' : 'NEU'}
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
    </div>
  )
}
