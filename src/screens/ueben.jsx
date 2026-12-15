import { useState, useRef, useEffect, useMemo, useContext } from 'react'
import { C, JP } from '../theme.js'
import { ProgressCtx } from '../state/ProgressContext.js'
import { dueItems } from '../useProgress.js'
import { KANA_DATA } from '../data/kana.js'
import { GRAMMAR } from '../data/grammar.js'
import { DIALOGS } from '../data/dialogs.js'
import { XP_PER_CARD, XP_PER_DIALOG, XP_PER_TALK } from '../lib/xp.js'
import { completedKanaList } from '../lib/kanaStats.js'
import { speak } from '../lib/speech.js'
import { SPEECH_INPUT_SUPPORTED } from '../lib/listen.js'
import { hasApiKey } from '../lib/claude.js'
import { srsItemInfo, cardDirection, shuffled, buildRounds, feedbackColor } from '../lib/srs.js'
import { talkForScene, grammarTalk, grammarTalkReward, grammarTalkRating, grammarTalkId } from '../lib/talk.js'
import { situationWorlds } from '../lib/situations.js'
import { weakKanaInfo } from '../lib/weakKana.js'
import { MIX_LABEL, buildMixTasks } from '../lib/mix.js'
import { learnedItems } from '../lib/learned.js'
import { buildReviewDeck, todayDeck, reviewSummary, cardCount, moreCount, MORE_CARDS, comebackOpenDeck, presentationOrder } from '../lib/reviewPlan.js'
import { comebackState } from '../lib/comeback.js'
import { startSession, rateCard, currentCard, isFinished, addCards } from '../lib/reviewSession.js'
import { pickDrill } from '../lib/grammarSrs.js'
import { Emoji, Card, Btn } from '../components/ui.jsx'
import { UebenHead, UebenEmpty, UebenDone } from '../components/ueben.jsx'
import { Flashcard } from '../components/Flashcard.jsx'
import { JourneyNext } from '../components/JourneyNext.jsx'
import { useReview } from '../hooks/useReview.js'
import { BuildStep } from '../components/BuildStep.jsx'
import { GrammarDrill } from '../components/grammarDrill.jsx'
import { DialogPlay } from './players.jsx'
import TalkPlay from './talk.jsx'

// Am Ende der Wiederholung nie „Wiederholen“ empfehlen (das deckt „N weitere“ ab) und
// keinen ruhigen „Für heute geschafft“-Hinweis doppelt zur Überschrift.
const skipReview = a => a.action === 'review' || a.action === 'rest'

// Die eine Wiederholung (Modus 'due') bzw. Fleiß (Modus 'free'). 'due' = das
// gedeckelte, priorisierte Deck aus lib/reviewPlan.js – alle Wiederholen-Einstiege
// der App landen hier. 'free' = Fleiß-Übung über ALLE gelernten Karten (begrenzte
// Session), auch wenn nichts fällig ist. Die Sitzungsregeln (Nochmal ans Ende, je
// Karte höchstens eine Bewertung, nur fällige Karten bewegen den Plan) stehen
// getestet in lib/reviewSession.js.
// extra: Einstieg über „N weitere“ (Tagesumfang erledigt) – ist das Tagesdeck leer,
// startet die Sitzung direkt mit den nächsten MORE_CARDS fälligen Karten.
// comeback: Auffrischungs-Karten des Willkommens-Ablaufs (lib/comeback.js) – das Deck
// kommt aus comebackOpenDeck (noch offene Karten und Kana-Plätze des Ablaufs); danach
// führt „Weiter“ zurück zur Reise, wo der Ablauf weitergeht.
// Abschluss: „Für heute geschafft“ + „N weitere“ wie bisher, dazu der nächste Schritt aus
// nextAction (<JourneyNext>) – aber nie „Wiederholen“ (das deckt „N weitere“ ab).
function SRSQuiz({ onClose, onJourney, initialMode = 'due', extra = false, comeback = false }) {
  const { progress, awardXp, settings } = useContext(ProgressCtx)
  // Die eine Schreibstelle in den Plan; „fällig + erste Bewertung“ entscheidet die Sitzung.
  const plan = useReview()

  const learned = learnedItems(progress)

  // Fleiß: gemischt, damit nicht immer dasselbe Schema (a, e, i, o, u …) abgefragt
  // wird. Wiederholung: WELCHE Karten, entscheidet die Rangliste (buildReviewDeck);
  // abgefragt werden sie gemischt, ohne zwei Karten eines Blocks hintereinander.
  const freeDeck = () => shuffled(learned).slice(0, settings.freeSize)

  const [round, setRound] = useState(() => {
    if (initialMode === 'free') {
      const due = dueItems(progress, learned)
      return { mode: 'free', s: startSession(freeDeck(), due) }
    }
    let deck
    if (comeback) {
      deck = comebackOpenDeck(progress, comebackState(progress))
    } else {
      deck = todayDeck(progress, settings)
      if (extra && deck.length === 0) deck = buildReviewDeck(progress, { limit: MORE_CARDS })
    }
    deck = presentationOrder(deck)
    return { mode: 'due', s: startSession(deck, deck) }
  })
  const [flipped, setFlipped] = useState(false)
  const { mode, s: session } = round
  // Jüngster Sitzungsstand, schon bevor neu gerendert ist: zwei Tipps im selben
  // Render-Durchgang sähen sonst beide denselben Stand und schrieben doppelt.
  const liveRef = useRef(session)
  const seenRound = useRef(round)
  if (seenRound.current !== round) { seenRound.current = round; liveRef.current = session }

  const { passed, lapses, repeats, total } = session
  const item = currentCard(session)

  // Eine Fleiß-Session über alle gelernten Karten – auch wenn nichts fällig ist.
  // Noch nicht bewertete fällige Karten der Wiederholung zählen weiter als fällig.
  const startFree = () => {
    const rated = new Set(session.rated)
    setRound({ mode: 'free', s: startSession(freeDeck(), dueItems(progress, learned).filter(k => !rated.has(k))) })
    setFlipped(false)
  }
  // „10 weitere“: die nächsten fälligen Karten nach Priorität, ohne die schon bewerteten.
  // Nur auf den End- und Leer-Ansichten der Wiederholung gebraucht – nicht bei
  // jedem Aufdecken und nie im Fleiß-Modus.
  const needMore = mode === 'due' && !comeback && (total === 0 || isFinished(session))
  const more = useMemo(
    () => needMore ? presentationOrder(buildReviewDeck(progress, { limit: MORE_CARDS, exclude: session.rated })) : [],
    [needMore, progress, session.rated])
  const addMore = () => {
    setRound(r => ({ ...r, s: addCards(r.s, more, more) }))
    setFlipped(false)
  }

  // Leerer Stapel: nichts fällig, Tagesumfang schon geschafft – oder im Fleiß-Modus
  // noch nichts gelernt.
  if (total === 0 && comeback) {
    return (
      <div style={{ padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>✅</div>
        <h3 style={{ fontSize: 18, marginBottom: 8 }}>Auffrischung erledigt</h3>
        <p style={{ color: C.textMuted, marginBottom: 16, lineHeight: 1.5 }}>Für den Wiedereinstieg ist keine Karte mehr offen.</p>
        {onJourney && <Btn onClick={onJourney} style={{ width: '100%', marginBottom: 8 }}>Weiter zum Wiedereinstieg →</Btn>}
        <Btn onClick={onClose} variant="ghost" style={{ width: '100%' }}>Zurück</Btn>
      </div>
    )
  }

  if (total === 0) {
    const canFree = mode !== 'free' && learned.length > 0
    const doneForToday = mode === 'due' && more.length > 0
    return (
      <div style={{ padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>{doneForToday ? '✅' : '🌿'}</div>
        <h3 style={{ fontSize: 18, marginBottom: 8 }}>
          {mode === 'free' ? 'Noch nichts zu üben' : doneForToday ? 'Für heute geschafft' : 'Nichts fällig'}
        </h3>
        <p style={{ color: C.textMuted, marginBottom: 16, lineHeight: 1.5 }}>
          {mode === 'free'
            ? 'Lerne erst ein paar Kana oder Wörter auf der Reise – dann kannst du hier nach Lust und Laune üben.'
            : doneForToday
              ? `Dein Tagesumfang (${reviewSummary(progress, settings).limit} Karten) ist erledigt. Der Rest wartet bis morgen – oder du machst noch ein paar.`
              : 'Aktuell sind keine Wiederholungen fällig. Du kannst trotzdem zur Übung alle gelernten Karten durchgehen.'}
        </p>
        {doneForToday && <Btn onClick={addMore} style={{ width: '100%', marginBottom: 8 }}>{moreCount(more.length)}</Btn>}
        {canFree && !doneForToday && <Btn onClick={startFree} variant="secondary" style={{ width: '100%', marginBottom: 8 }}>🔥 Trotzdem üben</Btn>}
        {mode === 'due' ? (
          <JourneyNext skip={skipReview} onClose={onClose} closeLabel="Zurück" variant={doneForToday ? 'secondary' : 'primary'}
            fallback={onJourney && <Btn onClick={onJourney} variant={doneForToday ? 'secondary' : 'primary'} style={{ width: '100%', marginBottom: 8 }}>Weiter auf der Reise →</Btn>} />
        ) : (
          // Fleiß ohne Gelerntes: wie die leeren Werkzeug-Übungen zuerst die nächste Station.
          <JourneyNext prefer="station" onClose={onClose} closeLabel="Zurück" />
        )}
      </div>
    )
  }

  if (isFinished(session) && comeback) {
    return (
      <div style={{ padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>🌱</div>
        <h3 style={{ fontSize: 18, marginBottom: 8 }}>Aufgefrischt!</h3>
        <p style={{ color: C.textMuted, marginBottom: 16 }}>
          {cardCount(passed)} · +{passed * XP_PER_CARD} XP
          {lapses > 0 && ` · ${lapses}× wiederholt`}
        </p>
        {onJourney && <Btn onClick={onJourney} style={{ width: '100%', marginBottom: 8 }}>Weiter zum Wiedereinstieg →</Btn>}
        <Btn onClick={onClose} variant="ghost" style={{ width: '100%' }}>Fertig</Btn>
      </div>
    )
  }

  if (isFinished(session)) {
    const canMore = mode === 'due' && more.length > 0
    return (
      <div style={{ padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>{mode === 'free' ? '🔥' : '✅'}</div>
        <h3 style={{ fontSize: 18, marginBottom: 8 }}>
          {mode === 'free' ? 'Fleiß-Session geschafft!' : 'Für heute geschafft!'}
        </h3>
        <p style={{ color: C.textMuted, marginBottom: 16 }}>
          {cardCount(passed)} · +{passed * XP_PER_CARD} XP
          {lapses > 0 && ` · ${lapses}× wiederholt`}
        </p>
        {canMore && <Btn onClick={addMore} style={{ width: '100%', marginBottom: 8 }}>{moreCount(more.length)}</Btn>}
        {mode === 'free' && learned.length > 0 && (
          <Btn onClick={startFree} style={{ width: '100%', marginBottom: 8 }}>🔥 Noch eine Runde</Btn>
        )}
        {mode === 'due' ? (
          <JourneyNext skip={skipReview} onClose={onClose} variant={canMore ? 'secondary' : 'primary'}
            fallback={onJourney && <Btn onClick={onJourney} variant={canMore ? 'secondary' : 'primary'} style={{ width: '100%', marginBottom: 8 }}>Weiter auf der Reise →</Btn>} />
        ) : (
          <JourneyNext onClose={onClose} variant="secondary" />
        )}
      </div>
    )
  }

  const info = srsItemInfo(item, progress.extraPhrases)
  const isRepeat = repeats.includes(item)
  const direction = cardDirection(item, (progress.srs || {})[item], { extraPhrases: progress.extraPhrases })

  // Zug, der gerade angezeigt wird (jede Bewertung erhöht passed oder lapses um 1).
  // Kämen zwei Aufrufe vor dem nächsten Render an (Doppeltipp, doppeltes onDone),
  // bewertete der zweite sonst die nächste, noch nicht gezeigte Karte – oder nach
  // „Nochmal“ mit nur einer Karte im Stapel dieselbe noch einmal, ungesehen.
  // Der Schlüssel allein reicht dafür nicht, der Zähler schon.
  const turn = passed + lapses
  const rate = (quality) => {
    const live = liveRef.current
    if (live.passed + live.lapses !== turn || currentCard(live) !== item) return
    // Schreiben (reviewCard) nur, wenn reviewSession es verlangt: erste Bewertung
    // einer fälligen Karte – auch „Nochmal“, dann ist sie in ein paar Stunden
    // wieder dran (z. B. in der Abend-Session; todayDeck nimmt sie dann auch bei
    // erschöpftem Tagesumfang mit); das spätere Bestehen in DIESER Sitzung
    // verschiebt den Plan nicht mehr.
    const { state, review } = rateCard(liveRef.current, quality)
    if (state === liveRef.current) return
    liveRef.current = state
    plan.rate(item, quality, { wasDue: !!review })
    if (quality >= 3) awardXp(XP_PER_CARD)
    setRound(r => ({ ...r, s: state }))
    setFlipped(false)
  }

  return (
    <div style={{ padding: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <span style={{ color: C.textMuted, fontSize: 13 }}>
          {mode === 'free' && <span style={{ color: '#C2410C', fontWeight: 700 }}>🔥 Fleiß · </span>}
          {comeback && <span style={{ color: C.matcha, fontWeight: 700 }}>🌱 Auffrischung · </span>}
          {passed} / {total} gekonnt · noch {session.queue.length}
        </span>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: C.textMuted, cursor: 'pointer', fontSize: 16 }}>✕</button>
      </div>

      {info.isGrammar ? (
        // Grammatik-Karte: Aufgabe statt Karteikarte, Bewertung aus der Antwort.
        <GrammarSrsCard key={`${item}/${passed}/${lapses}`} topic={info.topic}
          onDone={ok => rate(ok ? 4 : 1)} />
      ) : (
        <Flashcard key={`${item}/${passed}/${lapses}`} itemKey={item} direction={direction}
          extraPhrases={progress.extraPhrases} badge={isRepeat ? '🔁 nochmal' : null}
          flipped={flipped} onFlip={() => setFlipped(true)} onRate={rate} />
      )}
    </div>
  )
}

// Zieht bei jedem Auftauchen eine ANDERE Übung aus dem Thema – geübt werden soll
// die Regel, nicht das Auswendiglernen einer bestimmten Frage. Themen ohne
// Übungen blockieren nicht: sie werden durchgewinkt statt die Runde anzuhalten.
// Bewusst KEINE Flashcard: Grammatik-Karten sind Lückensatz-Aufgaben (GrammarDrill) mit
// automatischer Auswertung – kein Aufdecken, keine vier Selbstbewertungs-Knöpfe, keine
// Abfragerichtung. Die Bewertung (richtig = 4, falsch = 1) läuft über onDone in denselben
// Bewertungsweg wie jede Karteikarte – also auch über hooks/useReview.js
// („nur fällige Karten bewegen den Plan“).
function GrammarSrsCard({ topic, onDone }) {
  const [ex] = useState(() => pickDrill(topic))
  if (!ex) {
    return (
      <>
        <Card style={{ textAlign: 'center', padding: '22px 16px', marginBottom: 14 }}>
          <div style={{ fontSize: 42, fontFamily: JP, color: C.shu }}>{topic?.glyph || '文'}</div>
          <div style={{ fontWeight: 600, marginTop: 6 }}>{topic?.title || 'Grammatik'}</div>
          <div style={{ fontSize: 13, color: C.textMuted, marginTop: 6 }}>{topic?.summary}</div>
        </Card>
        <Btn onClick={() => onDone(true)} style={{ width: '100%' }}>Weiter →</Btn>
      </>
    )
  }
  return <GrammarDrill topic={topic} ex={ex} onDone={onDone} />
}

function PracticeQuiz({ mode, onClose }) {
  // mode: 'erkennen' (Zeichen → Lesung) | 'hoeren' (Audio → Zeichen)
  const { progress, awardXp, settings } = useContext(ProgressCtx)
  const learned = completedKanaList(progress.completedLessons || [])
  const [rounds] = useState(() => buildRounds(learned, settings.options).slice(0, settings.roundSize))
  const [idx, setIdx] = useState(0)
  const [answer, setAnswer] = useState(null)
  const [correctCount, setCorrectCount] = useState(0)

  // Bei „Hören" automatisch vorlesen, sobald eine neue Runde erscheint.
  const cur = rounds[idx]
  useEffect(() => {
    if (mode === 'hoeren' && cur) speak(cur.char)
  }, [mode, idx]) // eslint-disable-line

  if (learned.length < 4) {
    return <UebenEmpty onClose={onClose} text="Lerne zuerst ein paar Kana auf der Reise – dann kannst du sie hier üben." next={emptyNext(onClose)} />
  }

  if (idx >= rounds.length) {
    return <UebenDone correct={correctCount} total={rounds.length} onClose={onClose} next={doneNext(onClose)} />
  }

  const revealed = answer !== null
  const choose = (opt) => {
    if (revealed) return
    setAnswer(opt)
    if (opt === cur.char) { awardXp(XP_PER_CARD); setCorrectCount(c => c + 1) }
  }
  const next = () => { setAnswer(null); setIdx(i => i + 1) }

  return (
    <div style={{ padding: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <span style={{ color: C.textMuted, fontSize: 13 }}>
          {mode === 'erkennen' ? 'Erkennen' : 'Hören'} · {idx + 1} / {rounds.length}
        </span>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: C.textMuted, cursor: 'pointer', fontSize: 16 }}>✕</button>
      </div>

      {/* Aufgabe */}
      <Card style={{ textAlign: 'center', minHeight: 140, display: 'flex', flexDirection: 'column', justifyContent: 'center', marginBottom: 16 }}>
        {mode === 'erkennen' ? (
          <>
            <div style={{ fontSize: 80, fontFamily: JP, marginBottom: 4 }}>{cur.char}</div>
            <div style={{ fontSize: 13, color: C.textMuted }}>Welche Lesung?</div>
          </>
        ) : (
          <>
            <button onClick={() => speak(cur.char)}
              style={{ background: `${C.indigo}15`, border: `1px solid ${C.indigo}40`, borderRadius: 40,
                width: 80, height: 80, fontSize: 36, cursor: 'pointer', margin: '0 auto 8px' }}>🔊</button>
            <div style={{ fontSize: 13, color: C.textMuted }}>Welches Zeichen hast du gehört?</div>
          </>
        )}
      </Card>

      {/* Optionen */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {cur.options.map(opt => {
          const isCorrect = opt === cur.char
          const isChosen = opt === answer
          const fb = feedbackColor(!revealed ? 'neutral' : isCorrect ? 'correct' : isChosen ? 'wrong' : 'neutral')
          // Erkennen: Optionen sind Lesungen; Hören: Optionen sind Zeichen.
          const label = mode === 'erkennen' ? KANA_DATA[opt]?.romaji : opt
          return (
            <button key={opt} onClick={() => choose(opt)} disabled={revealed}
              style={{
                padding: '16px 8px', borderRadius: 8, border: `2px solid ${fb.border}`,
                background: fb.bg,
                fontSize: mode === 'erkennen' ? 18 : 28,
                fontFamily: mode === 'erkennen' ? 'inherit' : JP,
                fontWeight: 600, color: C.sumi, cursor: revealed ? 'default' : 'pointer',
              }}>{label}</button>
          )
        })}
      </div>

      {revealed && (
        <>
          <p style={{ textAlign: 'center', marginTop: 12, color: answer === cur.char ? C.matcha : C.shu, fontWeight: 600 }}>
            {answer === cur.char ? '✓ Richtig!' : `✗ Richtig: ${cur.char} (${KANA_DATA[cur.char]?.romaji})`}
          </p>
          <Btn onClick={next} style={{ marginTop: 12, width: '100%' }}>
            {idx === rounds.length - 1 ? 'Übung abschließen →' : 'Weiter →'}
          </Btn>
        </>
      )}
    </div>
  )
}

// ─── Screens ─────────────────────────────────────────────────────────────────

// Abschlüsse der Werkzeug-Übungen: der nächste Schritt aus nextAction (<JourneyNext>)
// statt eines reinen „Fertig“; leere Übung → zuerst die nächste Station der Reise.
const doneNext = onClose => <JourneyNext onClose={onClose} />
const emptyNext = onClose => <JourneyNext prefer="station" onClose={onClose} closeLabel="Zurück" />

// Tagesstatus — war früher der „Heute"-Tab, jetzt eingebettet im Kopf der Reise.

// Tippen: Kana ansehen, Lesung (Romaji) per Tastatur eingeben.
function TypeQuiz({ onClose }) {
  const { progress, awardXp, settings } = useContext(ProgressCtx)
  const learned = completedKanaList(progress.completedLessons || [])
  const [rounds] = useState(() => shuffled(learned).slice(0, settings.roundSize))
  const [idx, setIdx] = useState(0)
  const [val, setVal] = useState('')
  const [res, setRes] = useState(null)
  const [correct, setCorrect] = useState(0)
  const inputRef = useRef(null)
  useEffect(() => { inputRef.current?.focus() }, [idx])

  if (learned.length < 1) return <UebenEmpty onClose={onClose} text="Lerne zuerst ein paar Kana – dann kannst du sie hier tippen." next={emptyNext(onClose)} />
  if (idx >= rounds.length) return <UebenDone correct={correct} total={rounds.length} onClose={onClose} next={doneNext(onClose)} />

  const cur = rounds[idx]
  const answer = KANA_DATA[cur]?.romaji
  const revealed = res != null
  const check = () => { if (!val.trim()) return; const ok = val.trim().toLowerCase() === answer; setRes(ok); if (ok) { awardXp(XP_PER_CARD); setCorrect(c => c + 1) } }
  const next = () => { setVal(''); setRes(null); setIdx(i => i + 1) }

  return (
    <div style={{ padding: 20 }}>
      <UebenHead title="Tippen" idx={idx} total={rounds.length} onClose={onClose} />
      <Card style={{ textAlign: 'center', minHeight: 140, display: 'flex', flexDirection: 'column', justifyContent: 'center', marginBottom: 16 }}>
        <div style={{ fontSize: 80, fontFamily: JP, marginBottom: 6 }}>{cur}</div>
        <button onClick={() => speak(cur)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>🔊</button>
      </Card>
      <input ref={inputRef} value={val} onChange={e => setVal(e.target.value)} disabled={revealed}
        onKeyDown={e => { if (e.key === 'Enter') (revealed ? next() : check()) }}
        placeholder="Lesung tippen (z. B. ka)" autoCapitalize="none" autoCorrect="off"
        style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px', fontSize: 18, borderRadius: 10, textAlign: 'center', border: `2px solid ${feedbackColor(!revealed ? 'neutral' : res ? 'correct' : 'wrong').border}` }} />
      {revealed && (
        <p style={{ textAlign: 'center', marginTop: 12, color: res ? C.matcha : C.shu, fontWeight: 600 }}>
          {res ? '✓ Richtig!' : `✗ Richtig: ${answer}`}
        </p>
      )}
      <Btn onClick={revealed ? next : check} style={{ width: '100%', marginTop: 12 }}>
        {revealed ? (idx === rounds.length - 1 ? 'Fertig →' : 'Weiter →') : 'Prüfen'}
      </Btn>
    </div>
  )
}

// Satzbau: Satz aus Wort-Kacheln bauen (aus gelernten Grammatik-Beispielen).
function SentenceQuiz({ onClose }) {
  const { progress } = useContext(ProgressCtx)
  const done = progress.completedGrammar || []
  const [rounds] = useState(() => {
    const ex = GRAMMAR.filter(g => done.includes(g.id)).flatMap(g => g.examples)
    return shuffled(ex).slice(0, 6).map(e => {
      const ans = e.tokens.map(t => t.t).filter(t => t !== '。' && t !== '！')
      return { prompt: `Bilde: „${e.de}"`, tiles: ans, answer: ans, tr: e.de }
    })
  })
  const [idx, setIdx] = useState(0)
  const [solved, setSolved] = useState(false)

  if (rounds.length === 0) return <UebenEmpty onClose={onClose} text="Lerne zuerst Grammatik – dann kannst du hier Sätze bauen." next={emptyNext(onClose)} />
  if (idx >= rounds.length) return <UebenDone total={rounds.length} onClose={onClose} next={doneNext(onClose)} />
  const last = idx === rounds.length - 1

  return (
    <div style={{ padding: 20 }}>
      <UebenHead title="Satzbau" idx={idx} total={rounds.length} onClose={onClose} />
      <BuildStep key={idx} step={rounds[idx]} onSolved={() => setSolved(true)} />
      {solved && <Btn onClick={() => { setSolved(false); setIdx(i => i + 1) }} style={{ width: '100%', marginTop: 14 }}>{last ? 'Fertig →' : 'Weiter →'}</Btn>}
    </div>
  )
}

function MixQuiz({ onClose }) {
  const { progress, settings } = useContext(ProgressCtx)
  const kana = completedKanaList(progress.completedLessons || [])
  const learnedAll = learnedItems(progress)
  const sentencePool = GRAMMAR.filter(g => (progress.completedGrammar || []).includes(g.id)).flatMap(g => g.examples)

  const [tasks] = useState(() => buildMixTasks({ kana, learnedAll, sentencePool, settings }))
  // Nur WIRKLICH fällige Karten verschieben den Wiederholungsplan (wie bei „Fleiß"):
  // Schnappschuss der fälligen Karten beim Start, Regel in hooks/useReview.js.
  const { rate: cardReview } = useReview(() => dueItems(progress, learnedAll))
  const [idx, setIdx] = useState(0)
  const [score, setScore] = useState(0)

  if (tasks.length === 0) {
    return <UebenEmpty onClose={onClose} text="Lerne erst ein paar Kana, Wörter oder Grammatik – dann mischt die Wiederholung daraus." next={emptyNext(onClose)} />
  }
  if (idx >= tasks.length) {
    return <UebenDone correct={score} total={tasks.length} onClose={onClose} next={doneNext(onClose)} />
  }

  const next = (ok) => { if (ok) setScore(s => s + 1); setIdx(i => i + 1) }

  return (
    <div style={{ padding: 20 }}>
      <UebenHead title="Gemischt" idx={idx} total={tasks.length} onClose={onClose} />
      <MixStep key={idx} task={tasks[idx]} cardReview={cardReview} onNext={next} />
    </div>
  )
}

// Eine einzelne Aufgabe der gemischten Wiederholung – Rendering je nach Format.
function MixStep({ task, cardReview, onNext }) {
  // progress wird fuer die Karteikarten-Info gebraucht (uebernommene Wendungen
  // stehen in progress.extraPhrases) – fehlte es hier, brach die Runde bei der
  // ersten Karteikarte mit einem leeren Bildschirm ab.
  const { progress, awardXp } = useContext(ProgressCtx)
  const [answer, setAnswer] = useState(null)   // Multiple-Choice
  const [val, setVal] = useState('')           // Tippen-Eingabe
  const [typed, setTyped] = useState(null)      // Tippen-Ergebnis
  const [flipped, setFlipped] = useState(false) // Karteikarte aufgedeckt
  const [built, setBuilt] = useState(null)       // Satzbau-Ergebnis
  const inputRef = useRef(null)

  useEffect(() => {
    // „Hören" wird vorgelesen (das ist die Aufgabe); Karteikarten NICHT – sonst
    // verrät die Aussprache die Lesung, bevor man aufgedeckt hat. 🔊 bleibt manuell.
    if (task.type === 'hoeren') speak(task.char)
    if (task.type === 'tippen') inputRef.current?.focus()
  }, []) // eslint-disable-line

  const chip = (
    <div style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, letterSpacing: 0.3, marginBottom: 8 }}>
      {MIX_LABEL[task.type]}
    </div>
  )

  // ── Multiple-Choice: Erkennen / Hören ──
  if (task.type === 'erkennen' || task.type === 'hoeren') {
    const revealed = answer !== null
    const choose = (opt) => { if (revealed) return; setAnswer(opt); if (opt === task.char) awardXp(XP_PER_CARD) }
    return (
      <>
        {chip}
        <Card style={{ textAlign: 'center', minHeight: 140, display: 'flex', flexDirection: 'column', justifyContent: 'center', marginBottom: 16 }}>
          {task.type === 'erkennen' ? (
            <>
              <div style={{ fontSize: 80, fontFamily: JP, marginBottom: 4 }}>{task.char}</div>
              <div style={{ fontSize: 13, color: C.textMuted }}>Welche Lesung?</div>
            </>
          ) : (
            <>
              <button onClick={() => speak(task.char)}
                style={{ background: `${C.indigo}15`, border: `1px solid ${C.indigo}40`, borderRadius: 40, width: 80, height: 80, fontSize: 36, cursor: 'pointer', margin: '0 auto 8px' }}>🔊</button>
              <div style={{ fontSize: 13, color: C.textMuted }}>Welches Zeichen hast du gehört?</div>
            </>
          )}
        </Card>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {task.options.map(opt => {
            const isCorrect = opt === task.char
            const isChosen = opt === answer
            const fb = feedbackColor(!revealed ? 'neutral' : isCorrect ? 'correct' : isChosen ? 'wrong' : 'neutral')
            const label = task.type === 'erkennen' ? KANA_DATA[opt]?.romaji : opt
            return (
              <button key={opt} onClick={() => choose(opt)} disabled={revealed}
                style={{
                  padding: '16px 8px', borderRadius: 8, border: `2px solid ${fb.border}`,
                  background: fb.bg,
                  fontSize: task.type === 'erkennen' ? 18 : 28,
                  fontFamily: task.type === 'erkennen' ? 'inherit' : JP,
                  fontWeight: 600, color: C.sumi, cursor: revealed ? 'default' : 'pointer',
                }}>{label}</button>
            )
          })}
        </div>
        {revealed && (
          <>
            <p style={{ textAlign: 'center', marginTop: 12, color: answer === task.char ? C.matcha : C.shu, fontWeight: 600 }}>
              {answer === task.char ? '✓ Richtig!' : `✗ Richtig: ${task.char} (${KANA_DATA[task.char]?.romaji})`}
            </p>
            <Btn onClick={() => onNext(answer === task.char)} style={{ width: '100%', marginTop: 12 }}>Weiter →</Btn>
          </>
        )}
      </>
    )
  }

  // ── Tippen ──
  if (task.type === 'tippen') {
    const ans = KANA_DATA[task.char]?.romaji
    const revealed = typed !== null
    const check = () => { if (!val.trim()) return; const ok = val.trim().toLowerCase() === ans; setTyped(ok); if (ok) awardXp(XP_PER_CARD) }
    return (
      <>
        {chip}
        <Card style={{ textAlign: 'center', minHeight: 140, display: 'flex', flexDirection: 'column', justifyContent: 'center', marginBottom: 16 }}>
          <div style={{ fontSize: 80, fontFamily: JP, marginBottom: 6 }}>{task.char}</div>
          <button onClick={() => speak(task.char)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>🔊</button>
        </Card>
        <input ref={inputRef} value={val} onChange={e => setVal(e.target.value)} disabled={revealed}
          onKeyDown={e => { if (e.key === 'Enter') (revealed ? onNext(typed) : check()) }}
          placeholder="Lesung tippen (z. B. ka)" autoCapitalize="none" autoCorrect="off"
          style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px', fontSize: 18, borderRadius: 10, textAlign: 'center', border: `2px solid ${feedbackColor(!revealed ? 'neutral' : typed ? 'correct' : 'wrong').border}` }} />
        {revealed && (
          <p style={{ textAlign: 'center', marginTop: 12, color: typed ? C.matcha : C.shu, fontWeight: 600 }}>
            {typed ? '✓ Richtig!' : `✗ Richtig: ${ans}`}
          </p>
        )}
        <Btn onClick={revealed ? () => onNext(typed) : check} style={{ width: '100%', marginTop: 12 }}>
          {revealed ? 'Weiter →' : 'Prüfen'}
        </Btn>
      </>
    )
  }

  // ── Karteikarte (Selbstbewertung wie im SRS) ──
  if (task.type === 'karte') {
    const info = srsItemInfo(task.item, progress.extraPhrases)
    const rate = (q) => { cardReview(task.item, q); if (q >= 3) awardXp(XP_PER_CARD); onNext(q >= 3) }
    // Grammatik-Karten sind Aufgaben, keine Karteikarten – sonst stünde hier
    // der rohe Karten-Schlüssel („g:g11") auf der Vorderseite.
    if (info.isGrammar) {
      return (
        <>
          {chip}
          <GrammarSrsCard topic={info.topic} onDone={ok => rate(ok ? 4 : 1)} />
        </>
      )
    }
    const direction = cardDirection(task.item, (progress.srs || {})[task.item], { extraPhrases: progress.extraPhrases })
    return (
      <>
        {chip}
        <Flashcard itemKey={task.item} direction={direction} extraPhrases={progress.extraPhrases}
          flipped={flipped} onFlip={() => setFlipped(true)} onRate={rate} />
      </>
    )
  }

  // ── Satzbau (renutzt BuildStep) ──
  return (
    <>
      {chip}
      <BuildStep step={task.step} onSolved={(ok) => setBuilt(!!ok)} />
      {built !== null && <Btn onClick={() => onNext(built)} style={{ width: '100%', marginTop: 14 }}>Weiter →</Btn>}
    </>
  )
}

// Grammatik im Gespräch üben: Ein lockeres Small-Talk-Gespräch, das genau EINE
// Struktur immer wieder provoziert. Regeln kann man lesen und ankreuzen – sie im
// Sprechen zu treffen ist etwas anderes, und genau das fehlte zwischen
// Grammatik-Lektion und freiem Gespräch.
// Gespeichert als 'gt-<themaId>' in completedTalks (lib/talk.js): Bonus-XP nur beim
// ersten erreichten Ziel (grammarTalkReward), das Ergebnis bewertet die Grammatik-Karte
// g:<themaId> (grammarTalkRating: 4 bzw. 2). Zählt nicht als neue Station des Tages.
function GrammarTalkHub({ onClose }) {
  const { progress, completeTalk, reviewCard } = useContext(ProgressCtx)
  const [active, setActive] = useState(null) // { topic, talk }
  const aiReady = hasApiKey()
  const learned = GRAMMAR.filter(g => (progress.completedGrammar || []).includes(g.id))
  const talksDone = progress.completedTalks || []

  if (active) {
    const { topic, talk } = active
    return <TalkPlay talk={talk} alreadyDone={talksDone.includes(talk.id)}
      onComplete={() => {
        const r = grammarTalkReward(progress, topic.id, true)
        if (r.complete) completeTalk(r.id, r.xp, {})
      }}
      onResult={({ reachedGoal, userTurns }) => {
        const r = grammarTalkRating(progress, topic.id, { reachedGoal, userTurns })
        if (r) reviewCard(r.key, r.quality)
      }}
      onClose={() => setActive(null)} />
  }

  return (
    <div style={{ padding: '16px 16px 24px' }}>
      <button onClick={onClose} style={{ background: 'none', border: 'none', color: C.textMuted, fontSize: 14, cursor: 'pointer', padding: 0, marginBottom: 10 }}>← Üben</button>
      <h2 style={{ fontSize: 20, fontFamily: JP, color: C.indigo, margin: '0 0 4px' }}>文法を話す · Grammatik sprechen</h2>
      <p style={{ fontSize: 13, color: C.textMuted, marginBottom: 16, lineHeight: 1.6 }}>
        Ein lockeres Gespräch, das dich immer wieder in dieselbe Struktur zwingt. Kein Reiseziel,
        keine Wendung – nur diese eine Regel, bis sie im Mund sitzt.
      </p>
      {!aiReady && (
        <div style={{ background: `${C.shu}0E`, border: `1px solid ${C.shu}33`, borderRadius: 12, padding: '12px 14px', marginBottom: 14, fontSize: 13, color: C.sumi, lineHeight: 1.6 }}>
          🔑 Dafür braucht es einen eigenen API-Key (Einstellungen → Gespräch & KI).
        </div>
      )}
      {!learned.length && (
        <p style={{ fontSize: 14, color: C.textMuted }}>Lerne zuerst ein Grammatik-Thema auf der Reise.</p>
      )}
      {learned.map(topic => {
        const mastered = talksDone.includes(grammarTalkId(topic.id))
        return (
        <button key={topic.id} data-topic={topic.id} onClick={() => aiReady && setActive({ topic, talk: grammarTalk(topic) })} disabled={!aiReady}
          style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
            background: '#fff', border: `2px solid ${C.washiDark}`, borderRadius: 12,
            padding: '12px 14px', marginBottom: 8, opacity: aiReady ? 1 : 0.5,
            cursor: aiReady ? 'pointer' : 'default', boxShadow: '0 1px 3px rgba(33,31,27,0.06)' }}>
          <span style={{ fontSize: 26, fontFamily: JP, color: C.shu, width: 34, textAlign: 'center' }}>{topic.glyph}</span>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontWeight: 600, fontSize: 15, color: C.sumi }}>
              {topic.title}
              {mastered && <span style={{ fontSize: 12, color: C.matcha, marginLeft: 6 }} title="Im Gespräch gemeistert">✓</span>}
            </span>
            <span style={{ display: 'block', fontSize: 12, color: C.textMuted }}>{topic.summary}</span>
          </span>
          <span style={{ fontSize: 18, color: C.textMuted }}>{aiReady ? '›' : '🔑'}</span>
        </button>
        )
      })}
    </div>
  )
}

// ─── Menü: drei Gruppen statt 9 gleichrangiger Kacheln ───────────────────────

// Gruppen-Überschrift im Menü.
function GroupHead({ children, sub }) {
  return (
    <div style={{ margin: '20px 0 10px' }}>
      <div style={{ fontSize: 11, color: C.shu, fontWeight: 700, letterSpacing: 1 }}>{children}</div>
      {sub && <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{sub}</div>}
    </div>
  )
}

// Kachel für eine Übung in den Werkzeugen.
function ToolTile({ icon, title, sub, color, onClick, testId }) {
  return (
    <button onClick={onClick} data-mode={testId}
      style={{
        background: '#fff', border: `2px solid ${color}20`,
        borderRadius: 12, padding: '12px 12px', textAlign: 'left', cursor: 'pointer',
      }}>
      <div style={{ fontSize: 22, marginBottom: 4 }}>{icon}</div>
      <div style={{ fontWeight: 600, fontSize: 14, color: C.sumi, marginBottom: 2 }}>{title}</div>
      <div style={{ fontSize: 11, color: C.textMuted }}>{sub}</div>
    </button>
  )
}

// „Wiederholen“: EIN Knopf, dieselbe gedeckelte Sitzung wie im Heute-Kopf der Reise.
// Die Zahl ist der Rest des Tagesumfangs (reviewSummary) – die Fällig-Gesamtzahl steht
// bewusst nicht hier (nur im Label des Heute-Kopfs).
function ReviewGroup({ summary, onStart }) {
  const { due, today, limit } = summary
  if (today > 0) {
    return (
      <button data-testid="review-start" onClick={() => onStart('review')} className="tabi-press" style={{
        width: '100%', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
        background: C.shu, border: 'none', borderRadius: 14, color: '#fff',
        padding: '16px 18px', cursor: 'pointer',
        boxShadow: '0 2px 5px rgba(218,74,56,0.30), 0 8px 18px -10px rgba(218,74,56,0.5)',
      }}>
        <span style={{ fontSize: 26 }}>🗂</span>
        <span style={{ flex: 1 }}>
          <span style={{ display: 'block', fontWeight: 700, fontSize: 16 }}>Wiederholen · {cardCount(today)}</span>
          <span style={{ display: 'block', fontSize: 12, opacity: 0.9 }}>Die wichtigsten zuerst – dein Pensum für heute</span>
        </span>
        <span style={{ fontSize: 20 }}>›</span>
      </button>
    )
  }
  return (
    <Card style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <span style={{ fontSize: 26 }}>✅</span>
      <span style={{ flex: 1 }}>
        <span style={{ display: 'block', fontWeight: 600, fontSize: 14, color: C.sumi }}>{due > 0 ? 'Für heute geschafft' : 'Alles erledigt'}</span>
        <span style={{ display: 'block', fontSize: 12, color: C.textMuted }}>
          {due > 0 ? `Dein Tagesumfang (${limit} Karten) ist erledigt.` : 'Aktuell ist nichts zur Wiederholung fällig.'}
        </span>
      </span>
      {due > 0 && (
        <button data-testid="review-more" onClick={() => onStart('reviewMore')} style={{ background: 'none', border: `1px solid ${C.washiDark}`, borderRadius: 999, padding: '8px 12px', minHeight: 36, fontSize: 12, color: C.indigo, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          {moreCount(Math.min(due, MORE_CARDS))}
        </button>
      )}
    </Card>
  )
}

// Eine Szene mit ihren drei Stufen (DIDAKTIK.md, Gesprächs-Treppe): „Hören“ (abspielen +
// eine Verständnisfrage, bucht nichts), „Skript“ (die geskriptete Szene – gemeistert ab
// 2/3) und „Frei sprechen“ (KI-Gespräch, sobald die Szene gemeistert ist – talkGate –,
// nur mit eigenem API-Key). Vor dem Meistern steht „Frei“ gesperrt da, damit die Treppe
// sichtbar bleibt.
function SceneRow({ scene, aiReady, onListen, onPlay, onTalk }) {
  const { node, done, talk, talkOpen, talkDone } = scene
  const stageBtn = { flex: 1, minWidth: 92, minHeight: 40, borderRadius: 10, fontWeight: 600, fontSize: 13, fontFamily: 'inherit' }
  return (
    <div data-scene={scene.id} style={{
      background: '#fff', border: `2px solid ${done ? `${C.matcha}55` : C.washiDark}`, borderRadius: 12,
      padding: '12px 14px', marginBottom: 8, boxShadow: '0 1px 3px rgba(33,31,27,0.06)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Emoji name={node.emoji} size={34} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 15, color: C.sumi }}>
            {node.title}{node.review && <span style={{ fontWeight: 400, fontSize: 11, color: C.textMuted }}> · Mix</span>}
            {done && <span style={{ fontSize: 12, color: C.matcha, marginLeft: 6 }}>✓</span>}
          </div>
          <div style={{ fontSize: 12, color: C.textMuted }}>{node.goal}</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
        <button data-action="listen" onClick={onListen}
          style={{ ...stageBtn, border: `1.5px solid ${C.matcha}55`, background: `${C.matcha}0B`, color: C.matcha, cursor: 'pointer' }}>
          👂 Hören
        </button>
        <button data-action="play" onClick={onPlay}
          style={{ ...stageBtn, border: `1.5px solid ${C.indigo}55`, background: `${C.indigo}0B`, color: C.indigo, cursor: 'pointer' }}>
          ▶ Skript{done ? ' ✓' : ''}
        </button>
        {talk && (talkOpen ? (
          <button data-action="talk" onClick={() => aiReady && onTalk(talk)} disabled={!aiReady}
            title={aiReady ? undefined : 'Braucht einen eigenen API-Key (Einstellungen → Gespräch & KI).'}
            style={{ ...stageBtn, border: `1.5px dashed ${talkDone ? `${C.matcha}88` : aiReady ? `${C.indigo}55` : C.washiDark}`, background: '#fff', color: aiReady ? C.indigo : C.textMuted, cursor: aiReady ? 'pointer' : 'default', opacity: aiReady ? 1 : 0.7 }}>
            {aiReady ? '🗣' : '🔑'} Frei sprechen{talkDone ? ' ✓' : ''}
          </button>
        ) : (
          <button data-action="talk-locked" disabled title="Erst die Szene meistern (zwei Drittel richtig)."
            style={{ ...stageBtn, border: `1.5px dashed ${C.washiDark}`, background: 'none', color: C.textMuted, cursor: 'default', opacity: 0.7 }}>
            🔒 Frei
          </button>
        ))}
      </div>
      {talkOpen && aiReady && !SPEECH_INPUT_SUPPORTED && (
        <div style={{ fontSize: 11, color: C.textMuted, marginTop: 6 }}>Ohne Spracheingabe: Antworten werden getippt.</div>
      )}
    </div>
  )
}

// „Situationen“: die Szenen nach Welt, freigeschaltet nach denselben Pfadzuständen
// wie die Reise (lib/situations.js). Gesperrte Szenen haben keinen Knopf.
function SituationsGroup({ worlds, aiReady, grammarDone, onListen, onPlay, onTalk, onGrammarTalk }) {
  const shown = worlds.filter(w => w.scenes.some(s => s.playable))
  const lockedLater = worlds.filter(w => !w.scenes.some(s => s.playable)).reduce((a, w) => a + w.scenes.length, 0)
  return (
    <div data-testid="group-situations">
      {shown.length === 0 && (
        <p style={{ fontSize: 13, color: C.textMuted, margin: '0 0 10px' }}>Deine erste Szene wartet auf der Reise 旅.</p>
      )}
      {/* Der Key-Hinweis steht EINMAL über der Liste statt unter jeder Szene. */}
      {shown.length > 0 && !aiReady && (
        <p style={{ fontSize: 12, color: C.textMuted, margin: '0 0 10px' }}>🔑 „Frei sprechen“ braucht einen eigenen API-Key (Einstellungen → Gespräch & KI).</p>
      )}
      {shown.map(w => (
        <div key={w.world} style={{ marginBottom: 8 }}>
          <div style={{ fontSize: 14, fontFamily: JP, color: C.sumi }}>{w.world}</div>
          <div style={{ fontSize: 11, color: C.textMuted, marginBottom: 6 }}>{w.sub}</div>
          {w.scenes.map(s => s.playable ? (
            <SceneRow key={s.id} scene={s} aiReady={aiReady} onListen={() => onListen(s.id)} onPlay={() => onPlay(s.id)} onTalk={onTalk} />
          ) : (
            <div key={s.id} data-scene={s.id} data-locked="true"
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px', marginBottom: 8, borderRadius: 12, border: `1px dashed ${C.washiDark}`, color: C.textMuted, fontSize: 13 }}>
              <span>🔒</span>
              <span style={{ flex: 1 }}>{s.node.title}</span>
              <span style={{ fontSize: 11 }}>kommt auf der Reise</span>
            </div>
          ))}
        </div>
      ))}
      {lockedLater > 0 && (
        <p style={{ fontSize: 12, color: C.textMuted, margin: '0 0 10px' }}>
          {lockedLater === 1 ? 'Eine weitere Szene kommt' : `${lockedLater} weitere Szenen kommen`} auf der Reise.
        </p>
      )}
      <button data-mode="grammatiksprechen" onClick={onGrammarTalk}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
          background: '#fff', border: `2px solid #7B3FA020`, borderRadius: 12, padding: '12px 14px', cursor: 'pointer' }}>
        <span style={{ fontSize: 24 }}>🗣</span>
        <span style={{ flex: 1 }}>
          <span style={{ display: 'block', fontWeight: 600, fontSize: 14, color: C.sumi }}>Grammatik sprechen</span>
          <span style={{ display: 'block', fontSize: 11, color: C.textMuted }}>
            Eine Struktur im Gespräch · {grammarDone} {grammarDone === 1 ? 'Thema' : 'Themen'}{aiReady ? '' : ' · 🔑 API-Key nötig'}
          </span>
        </span>
        <span style={{ fontSize: 18, color: C.textMuted }}>›</span>
      </button>
    </div>
  )
}

// „Werkzeuge“: eingeklappt. Automatisch aufgeklappt nur, solange die gelernten Kana
// noch wackeln (lib/weakKana.js). Gemischt und Fleiß sind keine eigenen Hauptmodi
// mehr, bleiben aber hier erreichbar.
function ToolsGroup({ open, auto, weak, onToggle, onMode }) {
  return (
    <div data-testid="group-tools">
      <button onClick={onToggle} aria-expanded={open}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', background: 'none', border: `1px solid ${C.washiDark}`, borderRadius: 12, padding: '10px 14px', minHeight: 44, cursor: 'pointer' }}>
        <span style={{ fontSize: 20 }}>🧰</span>
        <span style={{ flex: 1 }}>
          <span style={{ display: 'block', fontWeight: 600, fontSize: 14, color: C.sumi }}>Werkzeuge</span>
          <span style={{ display: 'block', fontSize: 11, color: C.textMuted }}>Satzbau · Schrift auffrischen · freies Training</span>
        </span>
        <span style={{ fontSize: 14, color: C.textMuted }}>{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div style={{ marginTop: 10 }}>
          {auto && weak.isWeak && (
            <p style={{ fontSize: 12, color: C.textMuted, margin: '0 0 10px' }}>
              Aufgeklappt, weil noch {weak.weak} von {weak.learned} Kana wackeln – ein paar Runden Schrift lohnen sich.
            </p>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <ToolTile testId="satzbau" icon="🧩" title="Satzbau" sub="Wörter sortieren" color="#7B3FA0" onClick={() => onMode('satzbau')} />
          </div>
          <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 700, letterSpacing: 1, margin: '14px 0 8px' }}>SCHRIFT AUFFRISCHEN</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
            <ToolTile testId="erkennen" icon="👁" title="Erkennen" sub="Zeichen → Lesung" color={C.indigo} onClick={() => onMode('erkennen')} />
            <ToolTile testId="hoeren" icon="👂" title="Hören" sub="Was hörst du?" color={C.matcha} onClick={() => onMode('hoeren')} />
            <ToolTile testId="tippen" icon="⌨️" title="Tippen" sub="Kana → Lesung" color="#8B6914" onClick={() => onMode('tippen')} />
          </div>
          <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 700, letterSpacing: 1, margin: '14px 0 8px' }}>FREIES TRAINING</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <ToolTile testId="mix" icon="🎲" title="Gemischt üben" sub="Alle Übungsarten" color={C.indigo} onClick={() => onMode('mix')} />
            <ToolTile testId="fleiss" icon="🔥" title="Fleiß-Übung" sub="Alle Karten, jederzeit" color="#C2410C" onClick={() => onMode('fleiss')} />
          </div>
        </div>
      )}
    </div>
  )
}

export default function UebenScreen({ initialMode, onConsumeInitial, onJourney }) {
  const { progress, settings, completeDialog, completeTalk } = useContext(ProgressCtx)
  // WICHTIG: Alle Hooks stehen VOR dem ersten frühen return (Übungen weiter unten).
  const [mode, setMode] = useState(initialMode || null)
  const [scene, setScene] = useState(null)        // laufende Szene (ID) aus „Situationen“
  const [sceneMode, setSceneMode] = useState('script') // Stufe der Szene: 'listen' | 'script'
  const [talk, setTalk] = useState(null)          // laufendes freies Gespräch
  const [toolsOpen, setToolsOpen] = useState(null) // null = automatisch (schwache Kana)
  const [run, setRun] = useState(0)                // je Deep-Link eine frische Übung (key)
  // Einmaligen Deep-Link (z. B. „Wiederholen" aus dem Heute-Kopf oder aus einem
  // <NextStep>-Abschluss) ausführen und verbrauchen. Kommt er, während der Tab schon
  // offen ist, schließt er eine laufende Szene/ein Gespräch und startet die Übung neu.
  // Beim ersten Rendern steht der Modus schon (useState oben) – nur verbrauchen.
  const firstLink = useRef(true)
  useEffect(() => {
    const first = firstLink.current
    firstLink.current = false
    if (!initialMode) return
    if (!first) { setMode(initialMode); setScene(null); setTalk(null); setRun(r => r + 1) }
    onConsumeInitial?.()
  }, [initialMode]) // eslint-disable-line

  const close = () => setMode(null)
  // Freie Gespräche brauchen einen eigenen Anthropic-Key (der Gesprächspartner wird
  // live erzeugt). Ohne Key wird die Stufe erklärt statt versteckt.
  const aiReady = hasApiKey()

  // ─ Situationen: dieselben Abschluss-Regeln wie auf der Reise ─
  // XP und completeTalk nur beim ersten Mal (TalkPlay ruft onComplete nur ohne alreadyDone).
  if (talk) {
    return <TalkPlay talk={talk} alreadyDone={(progress.completedTalks || []).includes(talk.id)}
      onComplete={() => completeTalk(talk.id, XP_PER_TALK)}
      onClose={() => setTalk(null)} />
  }
  if (scene) {
    const node = DIALOGS.find(n => n.id === scene)
    // Ist das freie Gespräch zu dieser Szene spielbar, bietet der Abschluss es als
    // nächste Stufe an. completeDialog (samt XP) nur beim Erstabschluss und nur ab 2/3:
    // DialogPlay ruft onComplete nur ohne alreadyDone und mit gemeisterter Runde.
    // Hörstufe (mode 'listen'): bucht nichts, führt am Ende ins Skript.
    const follow = talkForScene(scene)
    return <DialogPlay node={node} mode={sceneMode} onScript={() => setSceneMode('script')}
      alreadyDone={(progress.completedDialogs || []).includes(scene)}
      onComplete={() => completeDialog(scene, XP_PER_DIALOG)}
      onFreeTalk={follow && aiReady ? () => { setScene(null); setTalk(follow) } : undefined}
      backLabel="Zurück zum Üben →" onClose={() => setScene(null)} />
  }

  // 'review' ist die eine Wiederholung; 'srs' bleibt als alter Name gültig.
  if (mode === 'review' || mode === 'srs') return <SRSQuiz key={run} onClose={close} onJourney={onJourney} />
  // „N weitere“ von der Fertig-Karte: gleiche Sitzung, aber gleich mit Nachschub.
  if (mode === 'reviewMore') return <SRSQuiz key={run} extra onClose={close} onJourney={onJourney} />
  // Auffrischungs-Karten des Willkommens-Ablaufs (Reise → Wiedereinstieg).
  if (mode === 'comeback') return <SRSQuiz key={run} comeback onClose={close} onJourney={onJourney} />
  if (mode === 'mix') return <MixQuiz onClose={close} />
  if (mode === 'fleiss') return <SRSQuiz initialMode="free" onClose={close} />
  if (mode === 'erkennen' || mode === 'hoeren') return <PracticeQuiz mode={mode} onClose={close} />
  if (mode === 'tippen') return <TypeQuiz onClose={close} />
  if (mode === 'satzbau') return <SentenceQuiz onClose={close} />
  if (mode === 'grammatiksprechen') return <GrammarTalkHub onClose={close} />

  const summary = reviewSummary(progress, settings)
  const worlds = situationWorlds(progress)
  const weak = weakKanaInfo(progress)
  const grammarDone = (progress.completedGrammar || []).length
  const toolsAuto = toolsOpen === null
  const openTools = toolsAuto ? weak.isWeak : toolsOpen

  return (
    <div style={{ padding: '16px 16px 0' }}>
      <h2 style={{ fontSize: 20, fontFamily: JP, color: C.indigo, marginBottom: 4 }}>
        練習 Üben
      </h2>
      <p style={{ fontSize: 13, color: C.textMuted, margin: 0 }}>
        Festigen, was du auf der Reise 旅 gelernt hast.
      </p>

      <GroupHead>WIEDERHOLEN</GroupHead>
      <div data-testid="group-review">
        <ReviewGroup summary={summary} onStart={setMode} />
      </div>

      <GroupHead sub="Erlebte Szenen hören, nachspielen und frei sprechen">SITUATIONEN</GroupHead>
      <SituationsGroup worlds={worlds} aiReady={aiReady} grammarDone={grammarDone}
        onListen={id => { setSceneMode('listen'); setScene(id) }}
        onPlay={id => { setSceneMode('script'); setScene(id) }}
        onTalk={setTalk} onGrammarTalk={() => setMode('grammatiksprechen')} />

      {/* Werkzeuge: der Aufklapp-Knopf ist zugleich die Überschrift. */}
      <div style={{ height: 20 }} />
      <ToolsGroup open={openTools} auto={toolsAuto} weak={weak}
        onToggle={() => setToolsOpen(!openTools)} onMode={setMode} />
    </div>
  )
}
