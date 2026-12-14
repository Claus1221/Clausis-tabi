import { useState, useRef, useEffect, useMemo, useContext } from 'react'
import { C, JP } from '../theme.js'
import { ProgressCtx } from '../state/ProgressContext.js'
import { dueItems } from '../useProgress.js'
import { KANA_DATA } from '../data/kana.js'
import { KANJI_ORIGIN } from '../data/kanjiOrigin.js'
import { GRAMMAR, GRAMMAR_GLYPH } from '../data/grammar.js'
import { DIALOGS } from '../data/dialogs.js'
import { XP_PER_CARD, XP_PER_DIALOG, XP_PER_TALK } from '../lib/xp.js'
import { completedKanaList } from '../lib/kanaStats.js'
import { speak, speakItem } from '../lib/speech.js'
import { SPEECH_INPUT_SUPPORTED } from '../lib/listen.js'
import { hasApiKey } from '../lib/claude.js'
import { srsItemInfo, SRS_RATINGS, shuffled, buildRounds, feedbackColor } from '../lib/srs.js'
import { dialogGate } from '../lib/dialog.js'
import { talkForScene, talkGate, grammarTalk } from '../lib/talk.js'
import { MIX_LABEL, buildMixTasks } from '../lib/mix.js'
import { learnedItems } from '../lib/learned.js'
import { buildReviewDeck, todayDeck, reviewSummary, cardCount, moreCount, MORE_CARDS, comebackOpenDeck } from '../lib/reviewPlan.js'
import { comebackState } from '../lib/comeback.js'
import { startSession, rateCard, currentCard, isFinished, addCards } from '../lib/reviewSession.js'
import { pickDrill } from '../lib/grammarSrs.js'
import { Emoji, Card, Btn } from '../components/ui.jsx'
import { CardNote, KanjiOrigin, TappableJp } from '../components/japanese.jsx'
import { UebenHead, UebenEmpty, UebenDone } from '../components/ueben.jsx'
import { BuildStep } from '../components/BuildStep.jsx'
import { GrammarDrill } from '../components/grammarDrill.jsx'
import { DialogPlay } from './players.jsx'
import TalkPlay from './talk.jsx'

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
function SRSQuiz({ onClose, onJourney, initialMode = 'due', extra = false, comeback = false }) {
  const { progress, awardXp, reviewCard, settings } = useContext(ProgressCtx)

  const learned = learnedItems(progress)

  // Fleiß: gemischt, damit nicht immer dasselbe Schema (a, e, i, o, u …) abgefragt
  // wird. Wiederholung: Reihenfolge nach Nutzen, so wie buildReviewDeck sie liefert.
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
    () => needMore ? buildReviewDeck(progress, { limit: MORE_CARDS, exclude: session.rated }) : [],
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
        {onJourney && mode === 'due' && <Btn onClick={onJourney} variant={doneForToday ? 'secondary' : 'primary'} style={{ width: '100%', marginBottom: 8 }}>Weiter auf der Reise →</Btn>}
        {canFree && !doneForToday && <Btn onClick={startFree} variant="secondary" style={{ width: '100%', marginBottom: 8 }}>🔥 Trotzdem üben</Btn>}
        <Btn onClick={onClose} variant="ghost" style={{ width: '100%' }}>Zurück</Btn>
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
        {mode === 'due' && onJourney && (
          <Btn onClick={onJourney} variant={canMore ? 'secondary' : 'primary'} style={{ width: '100%', marginBottom: 8 }}>Weiter auf der Reise →</Btn>
        )}
        {mode === 'free' && learned.length > 0 && (
          <Btn onClick={startFree} style={{ width: '100%', marginBottom: 8 }}>🔥 Noch eine Runde</Btn>
        )}
        <Btn onClick={onClose} variant="ghost" style={{ width: '100%' }}>Fertig</Btn>
      </div>
    )
  }

  const info = srsItemInfo(item, progress.extraPhrases)
  const isRepeat = repeats.includes(item)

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
    if (review) reviewCard(review.key, review.quality)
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
      <>
      <Card style={{ textAlign: 'center', minHeight: 180, display: 'flex', flexDirection: 'column', justifyContent: 'center', marginBottom: 16, position: 'relative' }}>
        {isRepeat && (
          <div style={{ position: 'absolute', top: 10, left: 12, fontSize: 11, color: C.shu, fontWeight: 600 }}>🔁 nochmal</div>
        )}
        <button onClick={() => speakItem(item)} title="Anhören"
          style={{ position: 'absolute', top: 8, right: 10, background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>🔊</button>
        <div style={{ fontSize: item.length > 6 ? 30 : item.length > 1 ? 52 : 80, fontFamily: JP, marginBottom: 12, lineHeight: 1.3 }}>{item}</div>
        {flipped ? (
          <>
            <div style={{ fontSize: 22, fontWeight: 700, color: C.indigo, marginBottom: 4 }}>{info.reading}</div>
            {info.sub && <div style={{ fontSize: 13, color: C.textMuted }}>{info.sub}</div>}
          </>
        ) : (
          <div style={{ color: C.textMuted, fontSize: 14 }}>Tippen zum Aufdecken</div>
        )}
      </Card>

      {flipped && [...item].some(c => KANJI_ORIGIN[c]) && (
        <div style={{ marginBottom: 12 }}>
          <KanjiOrigin jp={item} />
        </div>
      )}

      {flipped && <CardNote itemKey={item} />}

      {!flipped ? (
        <Btn onClick={() => setFlipped(true)} style={{ width: '100%' }} variant="secondary">
          Aufdecken
        </Btn>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>
          {SRS_RATINGS.map(([label, color, q]) => (
            <button key={label} onClick={() => rate(q)}
              style={{ padding: '10px 4px', borderRadius: 8, border: `2px solid ${color}`,
                background: `${color}15`, color, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
              {label}
            </button>
          ))}
        </div>
      )}
      </>
      )}
    </div>
  )
}

// Zieht bei jedem Auftauchen eine ANDERE Übung aus dem Thema – geübt werden soll
// die Regel, nicht das Auswendiglernen einer bestimmten Frage. Themen ohne
// Übungen blockieren nicht: sie werden durchgewinkt statt die Runde anzuhalten.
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
    return (
      <div style={{ padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>📚</div>
        <h3 style={{ fontSize: 18, marginBottom: 8 }}>Noch zu wenig gelernt</h3>
        <p style={{ color: C.textMuted, marginBottom: 16 }}>
          Lerne zuerst ein paar Kana im „Lernen"-Tab – dann kannst du sie hier üben.
        </p>
        <Btn onClick={onClose}>Zurück</Btn>
      </div>
    )
  }

  if (idx >= rounds.length) {
    return (
      <div style={{ padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>🎉</div>
        <h3 style={{ fontSize: 18, marginBottom: 8 }}>Übung fertig!</h3>
        <p style={{ color: C.textMuted, marginBottom: 16 }}>
          {correctCount} / {rounds.length} richtig · +{correctCount * XP_PER_CARD} XP
        </p>
        <Btn onClick={onClose}>Fertig</Btn>
      </div>
    )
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

  if (learned.length < 1) return <UebenEmpty onClose={onClose} text="Lerne zuerst ein paar Kana – dann kannst du sie hier tippen." />
  if (idx >= rounds.length) return <UebenDone correct={correct} total={rounds.length} onClose={onClose} />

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

  if (rounds.length === 0) return <UebenEmpty onClose={onClose} text="Lerne zuerst Grammatik – dann kannst du hier Sätze bauen." />
  if (idx >= rounds.length) return <UebenDone total={rounds.length} onClose={onClose} />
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
  const { progress, reviewCard, settings } = useContext(ProgressCtx)
  const kana = completedKanaList(progress.completedLessons || [])
  const learnedAll = learnedItems(progress)
  const sentencePool = GRAMMAR.filter(g => (progress.completedGrammar || []).includes(g.id)).flatMap(g => g.examples)

  const [tasks] = useState(() => buildMixTasks({ kana, learnedAll, sentencePool, settings }))
  // Nur WIRKLICH fällige Karten verschieben den Wiederholungsplan (wie bei „Fleiß").
  const [dueSet, setDueSet] = useState(() => new Set(dueItems(progress, learnedAll)))
  const [idx, setIdx] = useState(0)
  const [score, setScore] = useState(0)

  if (tasks.length === 0) {
    return <UebenEmpty onClose={onClose} text="Lerne erst ein paar Kana, Wörter oder Grammatik – dann mischt die Wiederholung daraus." />
  }
  if (idx >= tasks.length) {
    return <UebenDone correct={score} total={tasks.length} onClose={onClose} />
  }

  const cardReview = (item, q) => {
    if (dueSet.has(item)) {
      reviewCard(item, q)
      setDueSet(prev => { const n = new Set(prev); n.delete(item); return n })
    }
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
    return (
      <>
        {chip}
        <Card style={{ textAlign: 'center', minHeight: 180, display: 'flex', flexDirection: 'column', justifyContent: 'center', marginBottom: 16, position: 'relative' }}>
          <button onClick={() => speakItem(task.item)} title="Anhören"
            style={{ position: 'absolute', top: 8, right: 10, background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>🔊</button>
          <div style={{ fontSize: task.item.length > 1 ? 52 : 80, fontFamily: JP, marginBottom: 12 }}>{task.item}</div>
          {flipped ? (
            <>
              <div style={{ fontSize: 22, fontWeight: 700, color: C.indigo, marginBottom: 4 }}>{info.reading}</div>
              {info.sub && <div style={{ fontSize: 13, color: C.textMuted }}>{info.sub}</div>}
            </>
          ) : (
            <div style={{ color: C.textMuted, fontSize: 14 }}>Tippen zum Aufdecken</div>
          )}
        </Card>
        {flipped && [...task.item].some(c => KANJI_ORIGIN[c]) && (
          <div style={{ marginBottom: 12 }}>
            <KanjiOrigin jp={task.item} />
          </div>
        )}
        {flipped && <CardNote itemKey={task.item} />}
        {!flipped ? (
          <Btn onClick={() => setFlipped(true)} style={{ width: '100%' }} variant="secondary">Aufdecken</Btn>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>
            {SRS_RATINGS.map(([label, color, q]) => (
              <button key={label} onClick={() => rate(q)}
                style={{ padding: '10px 4px', borderRadius: 8, border: `2px solid ${color}`, background: `${color}15`, color, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                {label}
              </button>
            ))}
          </div>
        )}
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

function DialogHub({ onClose }) {
  const { progress, completeDialog, completeTalk } = useContext(ProgressCtx)
  const done = progress.completedDialogs || []
  const talksDone = progress.completedTalks || []
  const [active, setActive] = useState(null)
  const [activeTalk, setActiveTalk] = useState(null)

  const steps = DIALOGS.filter(n => !n.section)
  // Freie Gespräche brauchen einen eigenen Anthropic-Key (der Gesprächspartner
  // wird ja live erzeugt). Ohne Key wird die Stufe erklärt statt versteckt.
  const aiReady = hasApiKey()

  if (activeTalk) {
    return <TalkPlay talk={activeTalk} alreadyDone={talksDone.includes(activeTalk.id)}
      onComplete={() => completeTalk(activeTalk.id, XP_PER_TALK)}
      onClose={() => setActiveTalk(null)} />
  }

  if (active) {
    const node = DIALOGS.find(n => n.id === active)
    // Ist das freie Gespräch zu dieser Szene spielbar, bietet der Abschluss es
    // als nächste Stufe an – der beste Moment dafür ist direkt danach.
    const follow = talkForScene(active)
    return <DialogPlay node={node} alreadyDone={done.includes(active)}
      onComplete={() => completeDialog(active, XP_PER_DIALOG)}
      onFreeTalk={follow && aiReady ? () => { setActive(null); setActiveTalk(follow) } : undefined}
      onClose={() => setActive(null)} />
  }

  const doneCount = steps.filter(s => done.includes(s.id)).length

  return (
    <div style={{ padding: '16px 16px 24px' }}>
      <button onClick={onClose} style={{ background: 'none', border: 'none', color: C.textMuted, fontSize: 14, cursor: 'pointer', padding: 0, marginBottom: 10 }}>← Üben</button>
      <h2 style={{ fontSize: 20, fontFamily: JP, color: C.indigo, margin: '0 0 4px' }}>会話の道 · Gesprächspfad</h2>
      <p style={{ fontSize: 13, color: C.textMuted, marginBottom: 16 }}>
        Diese Szenen erlebst du als Stationen deiner Reise 旅 – hier kannst du sie jederzeit frei wiederholen. {doneCount}/{steps.length} gemeistert.
      </p>
      {DIALOGS.map((n, i) => {
        if (n.section) return (
          <div key={`s${i}`} style={{ margin: '18px 0 8px' }}>
            <div style={{ fontSize: 16, fontFamily: JP, color: C.sumi }}>{n.section}</div>
            <div style={{ fontSize: 12, color: C.textMuted }}>{n.sub}</div>
          </div>
        )
        const isDone = done.includes(n.id)
        const gate = dialogGate(n, progress, done)
        const si = steps.findIndex(s => s.id === n.id)
        const prevDone = si <= 0 || done.includes(steps[si - 1].id)
        const open = isDone || (gate.open && prevDone)
        const need = [...gate.missGrammar.map(g => GRAMMAR_GLYPH[g] || g), ...gate.missVocab]
        const lockHint = !gate.open ? `Erst in der Reise lernen: ${need.slice(0, 5).join(' · ')}`
          : !prevDone ? 'Vorige Szene zuerst abschließen' : null
        // Oberste Stufe der Gesprächs-Treppe: dieselbe Situation, aber frei und
        // mit einer unbekannten Wendung (siehe DIDAKTIK.md). Öffnet erst, wenn
        // die geskriptete Szene sitzt.
        const talk = talkForScene(n.id)
        const talkOpen = talk && talkGate(talk, progress).open
        const talkDone = talk && talksDone.includes(talk.id)
        return (
          <div key={n.id}>
            <button onClick={() => open && setActive(n.id)} disabled={!open}
              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
                background: '#fff', border: `2px solid ${isDone ? `${C.matcha}55` : open ? C.washiDark : C.washiDark}`,
                borderRadius: 12, padding: '12px 14px', marginBottom: talkOpen ? 0 : 8, opacity: open ? 1 : 0.5,
                cursor: open ? 'pointer' : 'default', boxShadow: '0 1px 3px rgba(33,31,27,0.06)' }}>
              <div style={{ position: 'relative' }}>
                <Emoji name={n.emoji} size={36} style={{ filter: open ? 'none' : 'grayscale(1)' }} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 15, color: C.sumi }}>{n.title}{n.review && <span style={{ fontWeight: 400, fontSize: 11, color: C.textMuted }}> · Mix</span>}</div>
                <div style={{ fontSize: 12, color: C.textMuted }}>{n.goal}</div>
                {!open && lockHint && (
                  <div style={{ fontSize: 11, color: C.shu, marginTop: 3, fontFamily: JP }}>🔒 {lockHint}</div>
                )}
              </div>
              <div style={{ fontSize: 18 }}>{isDone ? '✓' : open ? '›' : '🔒'}</div>
            </button>
            {talkOpen && (
              <button onClick={() => aiReady && setActiveTalk(talk)} disabled={!aiReady}
                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left',
                  background: aiReady ? `${C.indigo}0B` : '#fff',
                  border: `2px dashed ${talkDone ? `${C.matcha}66` : aiReady ? `${C.indigo}55` : C.washiDark}`,
                  borderTop: 'none', borderRadius: '0 0 12px 12px', padding: '9px 14px 11px', marginBottom: 8,
                  marginTop: -2, opacity: aiReady ? 1 : 0.6, cursor: aiReady ? 'pointer' : 'default' }}>
                <span style={{ fontSize: 18 }}>🗣</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, color: aiReady ? C.indigo : C.textMuted }}>
                    Frei sprechen · {talk.title}
                  </div>
                  <div style={{ fontSize: 11, color: C.textMuted }}>
                    {aiReady
                      ? 'Echtes Gespräch ohne Skript – es kommt anders als geübt.'
                      : 'Braucht einen eigenen API-Key (Einstellungen → KI-Bewertung).'}
                  </div>
                  {aiReady && !SPEECH_INPUT_SUPPORTED && (
                    <div style={{ fontSize: 11, color: C.textMuted }}>Ohne Spracheingabe: Antworten werden getippt.</div>
                  )}
                </div>
                <span style={{ fontSize: 15, color: C.textMuted }}>{talkDone ? '✓' : aiReady ? '›' : '🔑'}</span>
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}

// Grammatik im Gespräch üben: Ein lockeres Small-Talk-Gespräch, das genau EINE
// Struktur immer wieder provoziert. Regeln kann man lesen und ankreuzen – sie im
// Sprechen zu treffen ist etwas anderes, und genau das fehlte zwischen
// Grammatik-Lektion und freiem Gespräch.
function GrammarTalkHub({ onClose }) {
  const { progress, awardXp } = useContext(ProgressCtx)
  const [active, setActive] = useState(null)
  const aiReady = hasApiKey()
  const learned = GRAMMAR.filter(g => (progress.completedGrammar || []).includes(g.id))

  if (active) {
    return <TalkPlay talk={active} alreadyDone={false}
      onComplete={() => awardXp(XP_PER_TALK)}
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
          🔑 Dafür braucht es einen eigenen API-Key (Einstellungen → KI-Gesprächspartner).
        </div>
      )}
      {!learned.length && (
        <p style={{ fontSize: 14, color: C.textMuted }}>Lerne zuerst ein Grammatik-Thema auf der Reise.</p>
      )}
      {learned.map(topic => (
        <button key={topic.id} onClick={() => aiReady && setActive(grammarTalk(topic))} disabled={!aiReady}
          style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
            background: '#fff', border: `2px solid ${C.washiDark}`, borderRadius: 12,
            padding: '12px 14px', marginBottom: 8, opacity: aiReady ? 1 : 0.5,
            cursor: aiReady ? 'pointer' : 'default', boxShadow: '0 1px 3px rgba(33,31,27,0.06)' }}>
          <span style={{ fontSize: 26, fontFamily: JP, color: C.shu, width: 34, textAlign: 'center' }}>{topic.glyph}</span>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontWeight: 600, fontSize: 15, color: C.sumi }}>{topic.title}</span>
            <span style={{ display: 'block', fontSize: 12, color: C.textMuted }}>{topic.summary}</span>
          </span>
          <span style={{ fontSize: 18, color: C.textMuted }}>{aiReady ? '›' : '🔑'}</span>
        </button>
      ))}
    </div>
  )
}

export default function UebenScreen({ initialMode, onConsumeInitial, onJourney }) {
  const { progress, settings } = useContext(ProgressCtx)
  const [mode, setMode] = useState(initialMode || null)
  // einmaligen Deep-Link (z. B. „Wiederholen" aus Reise/Fortschritt) verbrauchen
  useEffect(() => { if (initialMode) onConsumeInitial?.() }, [])

  const close = () => setMode(null)
  // 'review' ist die eine Wiederholung; 'srs' bleibt als alter Name gültig.
  if (mode === 'review' || mode === 'srs') return <SRSQuiz onClose={close} onJourney={onJourney} />
  // „N weitere“ von der Fertig-Karte: gleiche Sitzung, aber gleich mit Nachschub.
  if (mode === 'reviewMore') return <SRSQuiz extra onClose={close} onJourney={onJourney} />
  // Auffrischungs-Karten des Willkommens-Ablaufs (Reise → Wiedereinstieg).
  if (mode === 'comeback') return <SRSQuiz comeback onClose={close} onJourney={onJourney} />
  if (mode === 'mix') return <MixQuiz onClose={close} />
  if (mode === 'fleiss') return <SRSQuiz initialMode="free" onClose={close} />
  if (mode === 'erkennen' || mode === 'hoeren') return <PracticeQuiz mode={mode} onClose={close} />
  if (mode === 'tippen') return <TypeQuiz onClose={close} />
  if (mode === 'satzbau') return <SentenceQuiz onClose={close} />
  if (mode === 'konversation') return <DialogHub onClose={close} />
  if (mode === 'grammatiksprechen') return <GrammarTalkHub onClose={close} />

  const { due, today, limit } = reviewSummary(progress, settings)
  const dialogsDone = (progress.completedDialogs || []).length
  const grammarDone = (progress.completedGrammar || []).length

  // Wiederholen-Banner: startet dieselbe Sitzung wie jeder andere Wiederholen-Knopf
  // der App. Die Zahl ist der Rest des Tagesumfangs (reviewSummary), nicht der
  // ganze Fällig-Berg – die wichtigsten Karten kommen zuerst.
  const dueBanner = today > 0 ? (
    <button onClick={() => setMode('review')} style={{
      width: '100%', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
      background: `${C.shu}12`, border: `2px solid ${C.shu}40`, borderRadius: 14,
      padding: '14px 16px', marginBottom: 16, cursor: 'pointer',
    }}>
      <span style={{ fontSize: 26 }}>🎯</span>
      <span style={{ flex: 1 }}>
        <span style={{ display: 'block', fontWeight: 700, fontSize: 15, color: C.shu }}>Wiederholen · {cardCount(today)}</span>
        <span style={{ display: 'block', fontSize: 12, color: C.textMuted }}>
          {due > today ? `Die wichtigsten zuerst – ${due} sind insgesamt fällig` : 'Jetzt wiederholen, bevor sie aus dem Kopf rutschen'}
        </span>
      </span>
      <span style={{ fontSize: 18, color: C.shu }}>›</span>
    </button>
  ) : (
    <Card style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
      <span style={{ fontSize: 26 }}>✅</span>
      <span style={{ flex: 1 }}>
        <span style={{ display: 'block', fontWeight: 600, fontSize: 14, color: C.sumi }}>{due > 0 ? 'Für heute geschafft' : 'Alles erledigt'}</span>
        <span style={{ display: 'block', fontSize: 12, color: C.textMuted }}>
          {due > 0 ? `Dein Tagesumfang (${limit} Karten) ist erledigt.` : 'Aktuell ist nichts zur Wiederholung fällig'}
        </span>
      </span>
      {due > 0 && (
        <button onClick={() => setMode('reviewMore')} style={{ background: 'none', border: `1px solid ${C.washiDark}`, borderRadius: 999, padding: '6px 12px', fontSize: 12, color: C.indigo, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          {Math.min(due, MORE_CARDS)} weitere
        </button>
      )}
    </Card>
  )

  const exercises = [
    { id: 'review', icon: '🗂', title: 'Wiederholen', sub: today > 0 ? `${cardCount(today)} für heute` : 'Für heute erledigt', color: C.shu },
    { id: 'fleiss', icon: '🔥', title: 'Fleiß-Übung', sub: 'Alle Karten, jederzeit', color: '#C2410C' },
    { id: 'mix', icon: '🎲', title: 'Gemischt üben', sub: 'Freies Training, alle Übungsarten', color: C.indigo },
    { id: 'erkennen', icon: '👁', title: 'Erkennen', sub: 'Zeichen → Lesung', color: C.indigo },
    { id: 'hoeren', icon: '👂', title: 'Hören', sub: 'Was hast du gehört?', color: C.matcha },
    { id: 'tippen', icon: '⌨️', title: 'Tippen', sub: 'Kana per Tastatur', color: '#8B6914' },
    { id: 'satzbau', icon: '🧩', title: 'Satzbau', sub: 'Wörter sortieren', color: '#7B3FA0' },
    { id: 'konversation', icon: '💬', title: 'Rollenspiel', sub: `Gesprächspfad · ${dialogsDone}/${DIALOGS.filter(n => !n.section).length}`, color: '#1A7A6E' },
    { id: 'grammatiksprechen', icon: '🗣', title: 'Grammatik sprechen', sub: `Eine Struktur im Gespräch · ${grammarDone} Themen`, color: '#7B3FA0' },
  ]

  return (
    <div style={{ padding: '16px 16px 0' }}>
      <h2 style={{ fontSize: 20, fontFamily: JP, color: C.indigo, marginBottom: 4 }}>
        Üben
      </h2>
      <p style={{ fontSize: 13, color: C.textMuted, marginBottom: 16 }}>
        Dein roter Faden ist die Reise 旅 – hier festigst du frei, was du dort gelernt hast.
      </p>

      {dueBanner}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {exercises.map(e => (
          <button key={e.id} onClick={() => setMode(e.id)}
            style={{
              background: '#fff', border: `2px solid ${e.color}20`,
              borderRadius: 12, padding: '14px 12px', textAlign: 'left',
              cursor: 'pointer',
            }}>
            <div style={{ fontSize: 24, marginBottom: 6 }}>{e.icon}</div>
            <div style={{ fontWeight: 600, fontSize: 14, color: C.sumi, marginBottom: 2 }}>{e.title}</div>
            <div style={{ fontSize: 11, color: C.textMuted }}>{e.sub}</div>
          </button>
        ))}
      </div>
    </div>
  )
}
