import { useState, useMemo, useContext, useEffect } from 'react'
import { C, JP } from '../theme.js'
import { ProgressCtx } from '../state/ProgressContext.js'
import { KANA_DATA } from '../data/kana.js'
import { ALL_WORDS } from '../data/words.js'
import { DIALOGS } from '../data/dialogs.js'
import { drillSpeech } from '../data/grammar.js'
import { phrasesFromTurns, dialogShakyWords, sceneMastered, listenQuestion, lineFuri } from '../lib/dialog.js'
import { XP_PER_CARD, XP_PER_DIALOG } from '../lib/xp.js'
import { speak, stopSpeaking, copyText } from '../lib/speech.js'
import { SPEECH_INPUT_SUPPORTED, startListening, stopListening, matchSpoken } from '../lib/listen.js'
import { hasApiKey, judgeAnswer } from '../lib/claude.js'
import { shuffled, feedbackColor } from '../lib/srs.js'
import { lessonWordQuiz, readableAt } from '../lib/kanaQuiz.js'
import { HAS_JP, renderFuri } from '../lib/furigana.jsx'
import { Card, Btn, Emoji } from '../components/ui.jsx'
import { UebenHead } from '../components/ueben.jsx'
import { StrokeDisplay, DrawCanvas } from '../components/kana.jsx'
import { SpeakLine } from '../components/grammarDrill.jsx'
import { WordDetail, TappableSentence, TappableJp } from '../components/japanese.jsx'

// ─── Lesson player ────────────────────────────────────────────────────────────

function QuizStep({ kana, onFinish }) {
  // Quiz einmalig aufbauen: jedes Kana einmal, gemischt, mit stabilen Optionen.
  const [quiz] = useState(() => {
    const pool = [...new Set(kana)]
    const allRomaji = [...new Set(Object.values(KANA_DATA).map(v => v.romaji))]
    return shuffled(pool).map(ch => {
      const correct = KANA_DATA[ch]?.romaji
      let distractors = [...new Set(pool.filter(k => k !== ch).map(k => KANA_DATA[k]?.romaji))]
        .filter(r => r && r !== correct)
      for (const r of shuffled(allRomaji)) {
        if (distractors.length >= 2) break
        if (r !== correct && !distractors.includes(r)) distractors.push(r)
      }
      distractors = shuffled(distractors).slice(0, 2)
      const options = shuffled([correct, ...distractors])
      return { char: ch, correct, options }
    })
  })

  const [qi, setQi] = useState(0)
  const [answer, setAnswer] = useState(null)
  const cur = quiz[qi]
  const isLastQ = qi === quiz.length - 1
  const revealed = answer !== null

  const next = () => {
    if (isLastQ) { onFinish(); return }
    setQi(qi + 1)
    setAnswer(null)
  }

  return (
    <div style={{ textAlign: 'center' }}>
      <p style={{ color: C.textMuted, fontSize: 13, marginBottom: 8 }}>
        Kurzer Check · {qi + 1} / {quiz.length}
      </p>
      <div style={{ fontSize: 72, fontFamily: JP, marginBottom: 20, color: C.sumi }}>
        {cur.char}
      </div>
      <p style={{ marginBottom: 16, fontWeight: 500 }}>Welche Lesung ist richtig?</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {cur.options.map(o => {
          const isCorrect = o === cur.correct
          const isChosen = o === answer
          const fb = feedbackColor(!revealed ? 'neutral' : isCorrect ? 'correct' : isChosen ? 'wrong' : 'neutral')
          return (
            <button key={o} onClick={() => !revealed && setAnswer(o)} disabled={revealed}
              style={{
                padding: '14px 8px', borderRadius: 8, border: `2px solid ${fb.border}`,
                background: fb.bg,
                fontSize: 18, fontWeight: 600, color: C.sumi,
                cursor: revealed ? 'default' : 'pointer',
              }}>{o}</button>
          )
        })}
      </div>
      {revealed && (
        <>
          <p style={{ marginTop: 12, color: answer === cur.correct ? C.matcha : C.shu, fontWeight: 600 }}>
            {answer === cur.correct ? '✓ Richtig!' : `✗ Richtig wäre: ${cur.correct}`}
          </p>
          <Btn onClick={next} style={{ marginTop: 12, width: '100%' }}>
            {isLastQ ? 'Quiz abschließen →' : 'Nächstes Zeichen →'}
          </Btn>
        </>
      )}
    </div>
  )
}

// Ein Wort des Lektionsquiz als Antwortknopf: beim Hören das Wort (Kana), beim Lesen
// die Bedeutung (Bild + Deutsch).
function WordOption({ kind, word }) {
  if (kind === 'hear') return <span style={{ fontFamily: JP, fontSize: 22 }}>{word.kana}</span>
  return (
    <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
      {word.emoji && <span style={{ fontSize: 22 }}>{word.emoji}</span>}
      <span style={{ fontSize: 14 }}>{word.de}</span>
    </span>
  )
}

// Lektionsquiz über die Wörter der Lektion (lib/kanaQuiz.js: lessonWordQuiz): abwechselnd
// „Wort hören → Wort wählen“ und „Wort lesen → Bedeutung wählen“.
export function WordQuizStep({ lesson, onFinish }) {
  const [quiz] = useState(() => lessonWordQuiz(lesson))
  const [qi, setQi] = useState(0)
  const [answer, setAnswer] = useState(null)
  const cur = quiz[qi]
  // Beim Hören das Wort gleich einmal abspielen (und bei jeder neuen Frage).
  useEffect(() => { if (cur?.kind === 'hear') speak(cur.word.kana) }, [qi]) // eslint-disable-line
  if (!cur) return null
  const isLastQ = qi === quiz.length - 1
  const revealed = answer !== null
  const right = answer === cur.word.kana

  const next = () => {
    if (isLastQ) { onFinish(); return }
    setQi(qi + 1)
    setAnswer(null)
  }

  return (
    <div style={{ textAlign: 'center' }}>
      <p style={{ color: C.textMuted, fontSize: 13, marginBottom: 8 }}>
        Wörter lesen · {qi + 1} / {quiz.length}
      </p>
      {cur.kind === 'hear' ? (<>
        <button onClick={() => speak(cur.word.kana)} aria-label="Wort anhören" style={{
          width: 96, height: 96, borderRadius: '50%', border: `2px solid ${C.indigo}40`,
          background: `${C.indigo}12`, fontSize: 40, cursor: 'pointer', marginBottom: 16,
        }}>🔊</button>
        <p style={{ marginBottom: 16, fontWeight: 500 }}>Welches Wort hörst du?</p>
      </>) : (<>
        <div style={{ fontSize: 56, fontFamily: JP, marginBottom: 16, color: C.sumi }}>{cur.word.kana}</div>
        <p style={{ marginBottom: 16, fontWeight: 500 }}>Was bedeutet das Wort?</p>
      </>)}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {cur.options.map(o => {
          const isCorrect = o.kana === cur.word.kana
          const isChosen = o.kana === answer
          const fb = feedbackColor(!revealed ? 'neutral' : isCorrect ? 'correct' : isChosen ? 'wrong' : 'neutral')
          return (
            <button key={o.kana} onClick={() => !revealed && setAnswer(o.kana)} disabled={revealed}
              style={{
                padding: '14px 8px', borderRadius: 8, border: `2px solid ${fb.border}`,
                background: fb.bg, fontWeight: 600, color: C.sumi, minHeight: 56,
                cursor: revealed ? 'default' : 'pointer',
              }}><WordOption kind={cur.kind} word={o} /></button>
          )
        })}
      </div>
      {revealed && (
        <>
          <p style={{ marginTop: 12, color: right ? C.matcha : C.shu, fontWeight: 600 }}>
            {right ? '✓ Richtig!' : '✗ Richtig wäre:'}
          </p>
          <button onClick={() => speak(cur.word.kana)} style={{
            marginTop: 6, background: `${C.indigo}10`, border: `1px solid ${C.indigo}30`, borderRadius: 10,
            padding: '6px 14px', cursor: 'pointer', color: C.sumi,
          }}>
            <span style={{ fontFamily: JP, fontSize: 20 }}>{cur.word.kana}</span>
            <span style={{ fontSize: 13, color: C.textMuted }}> · {cur.word.emoji ? `${cur.word.emoji} ` : ''}{cur.word.de} 🔊</span>
          </button>
          <Btn onClick={next} style={{ marginTop: 12, width: '100%' }}>
            {isLastQ ? 'Quiz abschließen →' : 'Nächstes Wort →'}
          </Btn>
        </>
      )}
    </div>
  )
}

// Ein Zeichen kennenlernen: groß, Lesung, 🔊 und kurz die Merkhilfe. Strichfolge und
// Nachzeichnen sind eine freiwillige Hilfe („✍️ Zeichen genauer ansehen“) – Kana lernt
// man vor allem über das Lesen in Wörtern (Quiz am Ende).
export function KanaIntroStep({ char }) {
  const [more, setMore] = useState(false)
  const data = KANA_DATA[char]
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 88, fontFamily: JP,
        color: C.sumi, lineHeight: 1, marginBottom: 12 }}>{char}</div>
      <div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginBottom: 16 }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: C.textMuted, marginBottom: 2 }}>Lesung</div>
          <div style={{ fontSize: 24, fontWeight: 700, color: C.indigo }}>{data?.romaji}</div>
        </div>
        {/* Keine „wie … im Deutschen“-Zeile: chi, shi, tsu, z … läse man deutsch falsch –
            die Aussprache kommt über 🔊. */}
      </div>
      <button onClick={() => speak(char)} style={{
        background: `${C.indigo}15`, border: `1px solid ${C.indigo}40`,
        borderRadius: 20, padding: '6px 16px', fontSize: 13, cursor: 'pointer',
        color: C.indigo, marginBottom: 16,
      }}>🔊 Aussprechen</button>
      {data?.tip && (
        <div style={{ background: `${C.shu}10`, borderRadius: 8, padding: 12, marginBottom: 14 }}>
          <p style={{ fontSize: 13, color: C.shu }}>💡 {data.tip}</p>
        </div>
      )}
      <button onClick={() => setMore(m => !m)} aria-expanded={more} style={{
        background: 'none', border: `1px dashed ${C.washiDark}`, borderRadius: 10,
        padding: '8px 14px', fontSize: 13, cursor: 'pointer', color: C.textMuted, width: '100%',
      }}>✍️ Zeichen genauer ansehen {more ? '▲' : '▼'}</button>
      {more && (
        <div style={{ marginTop: 14, textAlign: 'left' }}>
          <p style={{ textAlign: 'center', color: C.textMuted, fontSize: 13, marginBottom: 12 }}>
            Strichreihenfolge für <strong style={{ fontFamily: JP, fontSize: 20 }}>{char}</strong>
          </p>
          <StrokeDisplay char={char} />
          <p style={{ textAlign: 'center', fontSize: 12, color: C.textMuted, margin: '10px 0 16px' }}>
            Strichpfade: KanjiVG (CC BY-SA)
          </p>
          <p style={{ textAlign: 'center', color: C.textMuted, fontSize: 13, marginBottom: 12 }}>
            Schreibe <strong style={{ fontFamily: JP, fontSize: 20 }}>{char}</strong> nach (freiwillig)
          </p>
          <DrawCanvas char={char} />
        </div>
      )}
    </div>
  )
}

// Erklärkarte der Sonder-Lektion hx1 (data/kana.js: HX1.cards): ein Phänomen, die
// Formel und 2–3 Beispielwörter. Wörter mit noch unbekannten Grundzeichen sind klar
// „zum Hören“ markiert (lib/kanaQuiz.js: readableAt) – gelesen werden sie nicht abgefragt.
export function SmallMarksCard({ card, lessonId }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 72, fontFamily: JP, color: C.sumi, lineHeight: 1, marginBottom: 10 }}>{card.face}</div>
      <h3 style={{ fontSize: 17, color: C.indigo, margin: '0 0 8px' }}>{card.title}</h3>
      <p style={{ fontSize: 14, color: C.sumi, lineHeight: 1.6, margin: '0 0 10px' }}>{card.text}</p>
      {card.mark && (
        <div style={{ background: `${C.indigo}10`, borderRadius: 8, padding: '8px 10px', fontFamily: JP, fontSize: 16, color: C.indigo, marginBottom: 16 }}>
          {card.mark}
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {card.examples.map(ex => {
          const readable = readableAt(ex.kana, lessonId)
          return (
            <button key={ex.kana} onClick={() => speak(ex.kana)} style={{
              display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left',
              background: '#fff', border: `1px solid ${C.washiDark}`, borderRadius: 10,
              padding: '8px 12px', cursor: 'pointer', color: C.sumi,
            }}>
              <span style={{ fontSize: 22 }}>{ex.emoji}</span>
              <span style={{ fontFamily: JP, fontSize: 20, flex: 1 }}>{ex.kana}</span>
              <span style={{ fontSize: 13, color: C.textMuted }}>{ex.de}</span>
              <span style={{ fontSize: 11, color: readable ? C.matcha : C.textMuted, whiteSpace: 'nowrap' }}>
                {readable ? '🔊 lesbar' : '👂 zum Hören'}
              </span>
            </button>
          )
        })}
      </div>
      <p style={{ fontSize: 12, color: C.textMuted, marginTop: 10, lineHeight: 1.5 }}>
        👂 = Grundzeichen lernst du später – hier nur anhören.
      </p>
    </div>
  )
}

// Kana-Lektion. Ablauf: Einleitung → je Zeichen eine Seite (bzw. bei hx1 je Phänomen
// eine Erklärkarte) → Wortquiz → Abschluss. Ohne Wortliste fällt das Quiz auf
// Zeichen → Romaji (QuizStep) zurück.
export function LessonPlayer({ lesson, onComplete, onClose }) {
  const kana = lesson.kana || []
  const cards = kana.length ? [] : (lesson.cards || [])
  const items = kana.length ? kana : cards
  const hasWords = (lesson.words || []).length >= 2
  const totalSteps = items.length + 3 // Einleitung + Zeichen/Karten + Quiz + Abschluss
  const [step, setStep] = useState(0)

  const progress = Math.round((step / totalSteps) * 100)
  const isQuiz = step === totalSteps - 2
  const isLast = step === totalSteps - 1

  let content = null

  if (step === 0) {
    content = (
      <div style={{ textAlign: 'center', padding: '8px 0' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>🗾</div>
        <h2 style={{ fontSize: 22, fontFamily: JP, color: C.indigo, marginBottom: 8 }}>
          {lesson.title}
        </h2>
        {kana.length ? (
          <p style={{ color: C.textMuted, lineHeight: 1.6, marginBottom: 16 }}>
            In dieser Lektion lernst du {kana.length} {lesson.script || 'Hiragana'}-Zeichen kennen
            und liest sie gleich danach in echten Wörtern.
          </p>
        ) : (
          <p style={{ color: C.textMuted, lineHeight: 1.6, marginBottom: 16 }}>
            {lesson.sub ? <strong>{lesson.sub}. </strong> : null}
            Keine neuen Zeichen – nur kleine Zusätze, die aus bekannten Zeichen neue Laute machen.
            Danach liest du ein paar Wörter damit.
          </p>
        )}
        {kana.length > 0 && (
          <div style={{ background: `${C.indigo}15`, borderRadius: 8, padding: 12, marginBottom: 8 }}>
            <p style={{ fontSize: 13, color: C.indigo }}>
              💡 <strong>Tipp:</strong> Strichfolge und Nachschreiben findest du bei jedem Zeichen
              unter „✍️ Zeichen genauer ansehen“ – freiwillig.
            </p>
          </div>
        )}
      </div>
    )
  } else if (isLast) {
    content = (
      <div style={{ textAlign: 'center', padding: '8px 0' }}>
        <div style={{ fontSize: 56, marginBottom: 12 }}>🎉</div>
        <h2 style={{ fontSize: 22, fontFamily: JP, color: C.matcha, marginBottom: 8 }}>
          よくできました！
        </h2>
        <p style={{ color: C.textMuted, marginBottom: 4 }}>Sehr gut gemacht!</p>
        {kana.length ? (
          <p style={{ lineHeight: 1.6, marginBottom: 16 }}>
            Du hast <strong>{kana.length} Zeichen</strong> gelernt und in Wörtern gelesen.
            Diese kommen in deinen Wiederholungen wieder.
          </p>
        ) : (
          <p style={{ lineHeight: 1.6, marginBottom: 16 }}>
            Du kennst jetzt <strong>゛ ゜ ゃ っ ー</strong>. Sie begegnen dir ab jetzt in vielen Wörtern.
          </p>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          {(kana.length ? kana : cards.map(c => c.face)).map(k => (
            <span key={k} style={{
              fontSize: 28, fontFamily: JP,
              background: `${C.matcha}20`, borderRadius: 8, padding: '4px 12px',
            }}>{k}</span>
          ))}
        </div>
      </div>
    )
  } else if (isQuiz) {
    content = hasWords
      ? <WordQuizStep lesson={lesson} onFinish={() => setStep(s => s + 1)} />
      : <QuizStep kana={kana} onFinish={() => setStep(s => s + 1)} />
  } else if (kana.length) {
    const char = kana[step - 1]
    content = <KanaIntroStep key={char} char={char} />
  } else {
    const card = cards[step - 1]
    content = <SmallMarksCard key={card.id} card={card} lessonId={lesson.id} />
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, background: C.washi,
      display: 'flex', flexDirection: 'column', zIndex: 100,
    }}>
      {/* Header */}
      <div style={{ padding: '12px 16px', background: '#fff', borderBottom: `1px solid ${C.washiDark}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <button onClick={onClose} style={{
            background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: C.textMuted,
          }}>✕</button>
          <div style={{ flex: 1 }}>
            <div style={{ height: 6, background: C.washiDark, borderRadius: 3, overflow: 'hidden' }}>
              <div style={{
                height: '100%', width: `${progress}%`, background: C.shu,
                borderRadius: 3, transition: 'width 0.3s',
              }} />
            </div>
          </div>
          <span style={{ fontSize: 12, color: C.textMuted }}>{step}/{totalSteps}</span>
        </div>
        <h3 style={{ fontSize: 14, fontFamily: JP, color: C.indigo }}>
          {lesson.title}
        </h3>
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflow: 'auto', padding: 20 }}>
        {content}
      </div>

      {/* Footer – beim Quiz ausgeblendet, da das Quiz eigene Knöpfe hat */}
      {!isQuiz && (
        <div style={{ padding: '16px 20px', background: '#fff', borderTop: `1px solid ${C.washiDark}` }}>
          {isLast ? (
            <Btn onClick={onComplete} style={{ width: '100%' }}>
              Lektion abschließen ✓
            </Btn>
          ) : (
            <Btn onClick={() => setStep(s => s + 1)} style={{ width: '100%' }}>
              {step === 0 ? 'Los geht\'s →' : 'Weiter →'}
            </Btn>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Wörter: Block-Lernkurse (5 Wörter pro Block) ────────────────────────────

// Quiz am Ende eines Blocks: Kanji → Bedeutung wählen.
function BlockQuiz({ words, onFinish }) {
  const [quiz] = useState(() => {
    const allDe = [...new Set(ALL_WORDS.map(w => w.de))]
    return shuffled(words).map(w => {
      const distractors = shuffled(allDe.filter(d => d !== w.de)).slice(0, 3)
      return { kanji: w.kanji, kana: w.kana, correct: w.de, options: shuffled([w.de, ...distractors]) }
    })
  })
  const [qi, setQi] = useState(0)
  const [answer, setAnswer] = useState(null)
  const cur = quiz[qi]
  const isLast = qi === quiz.length - 1
  const revealed = answer !== null
  const next = () => { if (isLast) onFinish(); else { setQi(qi + 1); setAnswer(null) } }

  return (
    <div style={{ textAlign: 'center' }}>
      <p style={{ color: C.textMuted, fontSize: 13, marginBottom: 8 }}>Quiz · {qi + 1} / {quiz.length}</p>
      <div style={{ fontSize: 72, fontFamily: JP, marginBottom: 4, color: C.sumi }}>{cur.kanji}</div>
      <div style={{ fontSize: 14, color: C.textMuted, marginBottom: 16 }}>{cur.kana}</div>
      <p style={{ marginBottom: 16, fontWeight: 500 }}>Was bedeutet das?</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {cur.options.map(o => {
          const isCorrect = o === cur.correct
          const isChosen = o === answer
          const fb = feedbackColor(!revealed ? 'neutral' : isCorrect ? 'correct' : isChosen ? 'wrong' : 'neutral')
          return (
            <button key={o} onClick={() => !revealed && setAnswer(o)} disabled={revealed}
              style={{
                padding: '14px 8px', borderRadius: 8, border: `2px solid ${fb.border}`,
                background: fb.bg,
                fontSize: 15, fontWeight: 600, color: C.sumi, cursor: revealed ? 'default' : 'pointer',
              }}>{o}</button>
          )
        })}
      </div>
      {revealed && (
        <>
          <p style={{ marginTop: 12, color: answer === cur.correct ? C.matcha : C.shu, fontWeight: 600 }}>
            {answer === cur.correct ? '✓ Richtig!' : `✗ Richtig: ${cur.correct}`}
          </p>
          <Btn onClick={next} style={{ marginTop: 12, width: '100%' }}>
            {isLast ? 'Quiz abschließen →' : 'Nächstes →'}
          </Btn>
        </>
      )}
    </div>
  )
}

// Zeigt für jedes Kanji eines Wortes, woher es kommt (Piktogramm/Ideogramm/

export function BlockCourse({ block, onComplete, onClose }) {
  const words = block.words
  const totalSteps = words.length + 3 // intro + Wörter + Quiz + Abschluss
  const [step, setStep] = useState(0)

  const isIntro = step === 0
  const isQuiz = step === words.length + 1
  const isDone = step === words.length + 2
  const progress = Math.round((step / totalSteps) * 100)

  let content = null
  if (isIntro) {
    content = (
      <div style={{ textAlign: 'center', padding: '8px 0' }}>
        <div style={{ fontSize: 52, marginBottom: 12 }}>{block.theme}</div>
        <h2 style={{ fontSize: 22, fontFamily: JP, color: C.indigo, marginBottom: 8 }}>{block.title}</h2>
        <p style={{ color: C.textMuted, lineHeight: 1.6, marginBottom: 16 }}>
          In diesem Block lernst du {words.length} Wörter mit Kanji, Lesung und je einem Beispielsatz.
          Am Ende gibt es ein kurzes Quiz.
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
          {words.map(w => (
            <span key={w.kanji} style={{ fontSize: 28, fontFamily: JP, background: `${C.indigo}12`, borderRadius: 8, padding: '4px 12px' }}>{w.kanji}</span>
          ))}
        </div>
      </div>
    )
  } else if (isQuiz) {
    content = <BlockQuiz words={words} onFinish={() => setStep(s => s + 1)} />
  } else if (isDone) {
    content = (
      <div style={{ textAlign: 'center', padding: '8px 0' }}>
        <div style={{ fontSize: 56, marginBottom: 12 }}>🎉</div>
        <h2 style={{ fontSize: 22, fontFamily: JP, color: C.matcha, marginBottom: 8 }}>Block geschafft!</h2>
        <p style={{ lineHeight: 1.6, marginBottom: 16 }}>
          Du hast <strong>{words.length} Wörter</strong> gelernt. Die Kanji kommen ab jetzt in deinen Wiederholungen vor.
        </p>
      </div>
    )
  } else {
    content = <WordDetail key={words[step - 1].kanji} word={words[step - 1]} />
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: C.washi, display: 'flex', flexDirection: 'column', zIndex: 100 }}>
      <div style={{ padding: '12px 16px', background: '#fff', borderBottom: `1px solid ${C.washiDark}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: C.textMuted }}>✕</button>
          <div style={{ flex: 1, height: 6, background: C.washiDark, borderRadius: 3, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${progress}%`, background: C.shu, borderRadius: 3, transition: 'width 0.3s' }} />
          </div>
          <span style={{ fontSize: 12, color: C.textMuted }}>{step}/{totalSteps}</span>
        </div>
        <h3 style={{ fontSize: 14, fontFamily: JP, color: C.indigo }}>{block.theme} {block.title}</h3>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: 20 }}>{content}</div>

      {!isQuiz && (
        <div style={{ padding: '16px 20px', background: '#fff', borderTop: `1px solid ${C.washiDark}` }}>
          {isDone ? (
            <Btn onClick={onComplete} style={{ width: '100%' }}>Block abschließen ✓</Btn>
          ) : (
            <Btn onClick={() => setStep(s => s + 1)} style={{ width: '100%' }}>
              {isIntro ? 'Los geht\'s →' : 'Weiter →'}
            </Btn>
          )}
        </div>
      )}
    </div>
  )
}

// BlockPath/GrammarPath (parallele Lernpfade) entfernt — Fortschritt läuft über
// die Reise; nachgeschlagen wird in „Mein Japanisch → Nachschlagen“.

// Eine Anwendungs-Übung: Lücke füllen, Lösung wählen, Erklärung sehen.
function GrammarExercise({ ex, idx, total, onNext, isLast }) {
  const { awardXp } = useContext(ProgressCtx)
  const [ans, setAns] = useState(null)
  const revealed = ans != null
  const correct = ans === ex.a
  // Optionen pro Übung einmalig mischen (sonst steht die Lösung immer zuerst).
  const options = useMemo(() => shuffled(ex.options), [ex])

  const choose = (o) => {
    if (revealed) return
    setAns(o)
    if (o === ex.a) awardXp(XP_PER_CARD)
  }

  const shown = revealed ? ex.q.replace('＿', ex.a) : ex.q
  // Wie im Üben-Tab (s. components/grammarDrill.jsx): der gelöste Satz zum
  // Anhören – bei Lückensätzen erst nach der Antwort.
  const say = drillSpeech(ex)
  const hearable = say && (revealed || !ex.q.includes('＿'))

  return (
    <div style={{ textAlign: 'center' }}>
      <p style={{ color: C.textMuted, fontSize: 13, marginBottom: 12 }}>Anwenden · {idx} / {total}</p>

      <Card style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 24, fontFamily: JP, lineHeight: 1.6, color: C.sumi }}>
          {revealed ? shown : ex.q.split('＿').map((part, i, arr) => (
            <span key={i}>{part}{i < arr.length - 1 && (
              <span style={{ display: 'inline-block', minWidth: 36, borderBottom: `2px solid ${C.shu}`, color: C.shu }}>＿</span>
            )}</span>
          ))}
        </div>
        {hearable && <SpeakLine text={say} />}
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {options.map(o => {
          const isCorrect = o === ex.a
          const isChosen = o === ans
          const fb = feedbackColor(!revealed ? 'neutral' : isCorrect ? 'correct' : isChosen ? 'wrong' : 'neutral')
          return (
            <button key={o} onClick={() => choose(o)} disabled={revealed}
              style={{
                padding: '14px 8px', borderRadius: 8, border: `2px solid ${fb.border}`,
                background: fb.bg,
                fontSize: HAS_JP.test(o) ? 20 : 14,
                fontFamily: HAS_JP.test(o) ? JP : 'inherit',
                fontWeight: 600, color: C.sumi, cursor: revealed ? 'default' : 'pointer',
              }}>{o}</button>
          )
        })}
      </div>

      {revealed && (
        <>
          <p style={{ marginTop: 12, color: correct ? C.matcha : C.shu, fontWeight: 600 }}>
            {correct ? '✓ Richtig!' : `✗ Richtig: ${ex.a}`}
          </p>
          <div style={{ background: `${C.indigo}10`, border: `1px solid ${C.indigo}30`, borderRadius: 8, padding: 10, marginTop: 8, fontSize: 13, color: C.sumi }}>
            💡 {ex.hint}
          </div>
          <Btn onClick={onNext} style={{ marginTop: 12, width: '100%' }}>
            {isLast ? 'Übungen abschließen →' : 'Nächste Übung →'}
          </Btn>
        </>
      )}
    </div>
  )
}

export function GrammarLesson({ topic, alreadyDone, onDone, onClose }) {
  const exercises = topic.exercises || []
  const totalSteps = 1 + exercises.length + 1 // Erklärung + Übungen + Abschluss
  const [step, setStep] = useState(0)
  const [copied, setCopied] = useState(false)

  const isIntro = step === 0
  const isExercise = step >= 1 && step <= exercises.length
  const isDone = step === totalSteps - 1
  const progress = Math.round((step / (totalSteps - 1)) * 100)

  const clip =
    `Grammatik: ${topic.title}\n\n` +
    topic.body.map(s => (s.h ? `${s.h}: ` : '') + s.text).join('\n') +
    '\n\nBeispiele:\n' +
    topic.examples.map(e => `${e.jp}  (${e.kana})  – „${e.de}"`).join('\n')
  const handleCopy = async () => {
    const ok = await copyText(clip)
    if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1800) }
  }

  let content = null
  if (isIntro) {
    content = (
      <>
        <div style={{ textAlign: 'center', marginBottom: 16 }}>
          <div style={{ fontSize: 48, fontFamily: JP, color: C.shu }}>{topic.glyph}</div>
          <h2 style={{ fontSize: 20, color: C.indigo, marginTop: 4 }}>{topic.title}</h2>
        </div>
        {topic.body.map((s, i) => (
          <div key={i} style={{ marginBottom: 12 }}>
            {s.h && <div style={{ fontSize: 12, color: C.shu, fontWeight: 700, marginBottom: 2 }}>{s.h}</div>}
            <p style={{ fontSize: 14, color: C.sumi, lineHeight: 1.6 }}>{s.text}</p>
          </div>
        ))}
        <Card style={{ marginTop: 8 }}>
          <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 600, letterSpacing: 1, marginBottom: 4 }}>BEISPIELE</div>
          {topic.examples.map((ex, i) => <TappableSentence key={i} ex={ex} />)}
        </Card>
        <button onClick={handleCopy}
          style={{
            width: '100%', marginTop: 12, padding: '11px 0', borderRadius: 8,
            border: `1px solid ${copied ? C.matcha : C.washiDark}`,
            background: copied ? `${C.matcha}15` : '#fff',
            color: copied ? C.matcha : C.indigo, fontSize: 14, fontWeight: 600, cursor: 'pointer',
          }}>
          {copied ? '✓ Kopiert' : '📋 Thema kopieren'}
        </button>
      </>
    )
  } else if (isExercise) {
    content = (
      <GrammarExercise
        key={step}
        ex={exercises[step - 1]}
        idx={step}
        total={exercises.length}
        isLast={step === exercises.length}
        onNext={() => setStep(s => s + 1)}
      />
    )
  } else {
    content = (
      <div style={{ textAlign: 'center', padding: '8px 0' }}>
        <div style={{ fontSize: 56, marginBottom: 12 }}>🎉</div>
        <h2 style={{ fontSize: 22, fontFamily: JP, color: C.matcha, marginBottom: 8 }}>Geschafft!</h2>
        <p style={{ lineHeight: 1.6, marginBottom: 8 }}>
          Du hast <strong>{topic.title}</strong> verstanden und angewendet.
        </p>
        <div style={{ fontSize: 48, fontFamily: JP, color: C.shu }}>{topic.glyph}</div>
      </div>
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
          <h3 style={{ fontSize: 13, fontFamily: JP, color: C.indigo }}>{topic.glyph}</h3>
        </div>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: 20 }}>{content}</div>

      {!isExercise && (
        <div style={{ padding: '16px 20px', background: '#fff', borderTop: `1px solid ${C.washiDark}` }}>
          {isIntro && exercises.length > 0 ? (
            <Btn onClick={() => setStep(1)} style={{ width: '100%' }}>Anwenden – Übungen starten →</Btn>
          ) : (
            <Btn onClick={onDone} style={{ width: '100%' }} variant={alreadyDone && isIntro ? 'ghost' : 'primary'}>
              {isDone ? 'Verstanden ✓' : alreadyDone ? 'Gelesen ✓ – Schließen' : 'Verstanden ✓'}
            </Btn>
          )}
        </div>
      )}
    </div>
  )
}


// ─── Gesprächs-Szene (Rollenspiel) ────────────────────────────────────────────
// Kontext-Intro → Wechsel mit verblassenden Hilfen. Wird von der REISE (Szenen
// sind Stationen des Pfads) und vom Üben-Tab (freies Wiederholen) geteilt.
// ─── Aufwärmen vor einer Szene ───────────────────────────────────────────────
// Bisher begann eine Szene mit dem Ziel auf Deutsch – und dann sprach sofort der
// Gesprächspartner. Die Sätze, die man dabei braucht, hatte man als GANZEN Satz
// nie geübt: Die Vokabeln kamen einzeln in einem Wortblock vor, womöglich vor
// Tagen. Genau daher kam das Gefühl, ins kalte Wasser geworfen zu werden.
//
// Das Aufwärmen zeigt die Sätze zuerst (hören, Wörter antippen) und fragt sie
// dann einmal ab. Es ist zugleich die Festigungs-Bremse: In die Szene kommt nur,
// wer jeden Satz einmal wiedererkannt hat. Bremse heißt aber nicht Sperre –
// falsch Beantwortetes kommt einfach nochmal, beliebig oft.
function SceneWarmup({ node, phrases, shaky, onDone, onClose }) {
  // Zeigen: alle Sätze der Szene. Abfragen: höchstens fünf – bei den langen Szenen (d10–d12)
  // eine Auswahl, sonst dauert das Aufwärmen länger als die Szene.
  const [checks] = useState(() => (phrases.length > 5 ? shuffled(phrases).slice(0, 5) : phrases))
  const [overview, setOverview] = useState(true)
  // Warteschlange der noch zu erkennenden Sätze; Fehler wandern ans Ende.
  const [queue, setQueue] = useState(() => checks.map((_, i) => i))
  const [picked, setPicked] = useState(null)
  const [again, setAgain] = useState(false)   // dieser Satz kam schon einmal daneben

  const idx = queue[0]
  const current = checks[idx]
  const options = useMemo(() => shuffled(checks.map(p => p.jp)), [idx, again])

  if (overview) {
    return (
      <div style={{ padding: 20 }}>
        <UebenHead title={node.title} idx={0} total={0} onClose={onClose} />
        <Card style={{ padding: '16px 18px' }}>
          <div style={{ fontSize: 11, color: C.textMuted, letterSpacing: 1, marginBottom: 4 }}>DAS BRAUCHST DU GLEICH</div>
          <p style={{ fontSize: 13, color: C.textMuted, margin: '0 0 14px', lineHeight: 1.6 }}>
            Hör dir die Sätze einmal an und tipp die Wörter an, die du noch nicht kennst.
          </p>
          {phrases.map((p, i) => (
            <div key={p.jp} style={{ paddingTop: i ? 12 : 0, marginTop: i ? 12 : 0, borderTop: i ? `1px solid ${C.washiDark}` : 'none' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <button onClick={() => speak(p.jp)} aria-label="Anhören"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 17, padding: 0, lineHeight: 1.6 }}>🔊</button>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <TappableJp furi text={p.jp} size={18} />
                  {p.de && <div style={{ fontSize: 12.5, color: C.textMuted, marginTop: 2 }}>„{p.de}"</div>}
                </div>
              </div>
            </div>
          ))}
        </Card>
        {shaky.length > 0 && (
          <div style={{ background: `${C.shu}0E`, border: `1px solid ${C.shu}33`, borderRadius: 12, padding: '11px 14px', marginTop: 12, fontSize: 12.5, color: C.sumi, lineHeight: 1.6 }}>
            🌱 Noch frisch im Wiederholungsplan: <span style={{ fontFamily: JP }}>{shaky.slice(0, 4).join(' · ')}</span> – die kommen gleich vor.
          </div>
        )}
        <Btn onClick={() => setOverview(false)} style={{ width: '100%', marginTop: 16 }}>Kurz abfragen →</Btn>
      </div>
    )
  }

  const revealed = picked != null
  const correct = revealed && picked === current.jp
  const choose = (o) => { if (revealed) return; setPicked(o) }
  const next = () => {
    const wasRight = picked === current.jp
    setPicked(null)
    if (wasRight) {
      const rest = queue.slice(1)
      if (!rest.length) { onDone(); return }
      setQueue(rest)
    } else {
      // Nicht erkannt → derselbe Satz kommt am Ende nochmal.
      setQueue(q => [...q.slice(1), q[0]])
      setAgain(a => !a)
    }
  }

  return (
    <div style={{ padding: 20 }}>
      <UebenHead title={node.title} idx={checks.length - queue.length} total={checks.length} onClose={onClose} />
      <p style={{ fontSize: 11, color: C.textMuted, letterSpacing: 1, margin: '0 0 6px' }}>WIE SAGST DU DAS?</p>
      <Card style={{ padding: '16px 18px', marginBottom: 14 }}>
        <div style={{ fontSize: 17, fontWeight: 600, color: C.sumi }}>„{current.de}"</div>
      </Card>
      <div style={{ display: 'grid', gap: 8 }}>
        {options.map(o => {
          const isRight = o === current.jp
          const fb = feedbackColor(!revealed ? 'neutral' : isRight ? 'correct' : o === picked ? 'wrong' : 'neutral')
          return (
            <button key={o} onClick={() => choose(o)} disabled={revealed}
              style={{ padding: '12px 14px', borderRadius: 10, border: `2px solid ${fb.border}`, background: fb.bg,
                fontSize: 17, fontFamily: JP, color: C.sumi, textAlign: 'left', cursor: revealed ? 'default' : 'pointer' }}>{renderFuri(lineFuri(o))}</button>
          )
        })}
      </div>
      {revealed && (
        <>
          <p style={{ marginTop: 12, fontWeight: 600, color: correct ? C.matcha : C.shu }}>
            {correct ? '✓ Genau so.' : '✗ Noch nicht – der Satz kommt gleich nochmal.'}
          </p>
          <button onClick={() => speak(current.jp)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 13, color: C.textMuted, fontFamily: 'inherit' }}>🔊 anhören</button>
          <Btn onClick={next} style={{ width: '100%', marginTop: 12 }}>
            {correct && queue.length === 1 ? 'Los geht\u2019s →' : 'Weiter →'}
          </Btn>
        </>
      )}
    </div>
  )
}

// Nächsthöhere Hilfe-Stufe für eine bereits gemeisterte Szene.
const HARDER_SCAFFOLD = { voll: 'mittel', mittel: 'frei', frei: 'frei' }

// Szene in drei Stufen (DIDAKTIK.md, Gesprächs-Treppe): mode 'listen' = Hörstufe
// (DialogListen: abspielen, dann EINE Verständnisfrage, kein Abschluss), sonst die
// Skript-Szene (DialogRun). Die Skript-Szene gilt erst ab 2/3 beim ersten Versuch
// richtiger Antworten als gemeistert (lib/dialog.js: sceneMastered). Darunter gibt es
// „Fast!“ und die Runde „Nochmal, diesmal mit Hilfe“ (volle Hilfe, mit Aufwärmen) –
// dieser Wrapper startet sie frisch (key), damit kein Zustand der ersten Runde bleibt.
// Alle Hooks stehen vor dem Verzweigen.
//
// Props wie DialogRun, dazu:
//   mode      'listen' für die Hörstufe (sonst Skript)
//   onScript  (nur Hörstufe, optional) „Jetzt die Szene spielen“ am Ende
export function DialogPlay({ mode, onScript, ...props }) {
  const [run, setRun] = useState(0)
  const [helped, setHelped] = useState(false)
  if (mode === 'listen') {
    return <DialogListen node={props.node} onClose={props.onClose} onScript={onScript} backLabel={props.backLabel} />
  }
  return <DialogRun key={run} {...props} helped={helped}
    onRetry={() => { setHelped(true); setRun(r => r + 1) }} />
}

// `onFreeTalk` (optional): Gibt es zu dieser Szene ein freies Gespräch und ist
// es spielbar, bietet der Abschluss-Bildschirm es als nächste Stufe an – genau
// im richtigen Moment, solange die Situation noch frisch ist. Nur nach einer
// gemeisterten Runde (≥ 2/3).
// onComplete: Abschluss + XP (completeDialog) – nur ohne alreadyDone UND nur, wenn die
// Runde gemeistert ist (≥ 2/3). Bereits erledigte Szenen bleiben erledigt, egal wie die
// Runde ausgeht.
// preferSpeak: Antwort bevorzugt sprechen, auch ohne die Einstellung „speakDialogs“
// (Wiedereinstieg); ohne Spracherkennung bleibt es beim Antippen. onFinish({ mastered }):
// wird beim Erreichen des Endes JEDER Runde gerufen – unabhängig vom Ergebnis und auch
// bei alreadyDone (der Wiedereinstieg geht so immer weiter, gebucht wird dort nichts).
// scaffoldOverride (optional): feste Hilfe-Stufe statt der automatischen Wahl – etwa im
// Wiedereinstieg, wo eine gemeisterte Szene nicht schwerer werden soll (lib/comeback.js).
// helped: Runde „Nochmal, diesmal mit Hilfe“ – volle Hilfe, und das Aufwärmen kommt
// gleich vorweg (ohne Intro): gerade die ersten Szenen laufen ohnehin schon mit voller
// Hilfe, dort ist das Aufwärmen die eigentliche zusätzliche Hilfe.
// onRetry: startet diese Runde (vom Wrapper DialogPlay gesetzt).
// backLabel (optional): Text des Rücksprung-Knopfs am Ende, passend zum Ort („Zurück zur
// Reise →“, „Zurück zum Üben →“, „Zurück zum Wiedereinstieg →“); Standard wie bisher.
function DialogRun({ node, alreadyDone, onComplete, onClose, onFreeTalk, preferSpeak = false, onFinish, scaffoldOverride, helped = false, onRetry, backLabel = 'Zurück zum Pfad →' }) {
  const { progress, awardXp, settings } = useContext(ProgressCtx)
  const [turns] = useState(() => {
    if (node.review) {
      const pool = node.from.flatMap(id => DIALOGS.find(d => d.id === id)?.turns || [])
      return shuffled(pool).slice(0, 5)
    }
    return node.turns
  })
  // Verblassende Hilfen wachsen mit dem Können: Wer die Szene schon gemeistert
  // hat, spielt sie beim nächsten Mal eine Stufe schwerer. Sonst übt der dritte
  // Durchgang nur noch das Wiedererkennen der immer gleichen Anzeige statt der
  // Sprache – und genau davor schützt die nächste Stufe (freies Gespräch) auch.
  const scaffold = helped ? 'voll'
    : scaffoldOverride ? scaffoldOverride
    : node.review ? 'mittel'
    : alreadyDone ? (HARDER_SCAFFOLD[node.scaffold] || node.scaffold)
    : node.scaffold
  // Die Sätze, die diese Szene verlangt – Grundlage fürs Aufwärmen.
  const phrases = useMemo(() => phrasesFromTurns(turns), [turns])
  const shaky = useMemo(() => dialogShakyWords(node, progress), [node, progress])
  const [phase, setPhase] = useState(helped ? (phrases.length ? 'warmup' : 'play') : 'intro')
  const [turn, setTurn] = useState(0)
  const [ans, setAns] = useState(null)
  const [score, setScore] = useState(0)
  // Erster Versuch in diesem Zug schon verfehlt (KI hat eine frei gesprochene Antwort
  // inhaltlich abgelehnt)? Dann zählt ein späterer Treffer nicht mehr für score –
  // score bleibt „beim ersten Versuch richtig“. Nicht erkannte Sprache zählt nicht als
  // Fehlversuch. Pro Zug zurückgesetzt.
  const [missed, setMissed] = useState(false)
  // Extra-Einblendung der NPC-Zeile im Audio-only-Modus (sonst bliebe sie stumm,
  // wenn man partout nicht draufkommt) – pro Zug zurückgesetzt.
  const [peeked, setPeeked] = useState(false)
  // Antwortoptionen pro Zug einmalig mischen (sonst steht die richtige zuerst).
  const options = useMemo(() => shuffled(turns[turn]?.options || []), [turns, turn])

  // Sprech-Modus: Antwort per Mikrofon statt Antippen (Antippen bleibt möglich).
  const speakMode = (settings.speakDialogs || preferSpeak) && SPEECH_INPUT_SUPPORTED
  const [mic, setMic] = useState(false)     // hört die Erkennung gerade zu?
  const [interim, setInterim] = useState('')// Live-Zwischenstand während des Sprechens
  const [heard, setHeard] = useState(null)  // letztes Ergebnis: { text, ok, free?, err? }
  const [judging, setJudging] = useState(false) // wartet auf KI-Bewertung einer freien Antwort
  // Auf der Stufe „frei" mit Mikrofon sind die Antwortmöglichkeiten zunächst
  // verdeckt: Erst selbst formulieren, dann (wer nicht weiterweiß) nachsehen.
  // Das ist die Brücke zum freien Gespräch, wo es gar keine Vorgaben mehr gibt.
  const [showOptions, setShowOptions] = useState(false)
  useEffect(() => () => stopListening(), []) // Szene verlassen → Mikro schließen

  // Gemeistert ab 2/3 beim ersten Versuch richtiger Antwortzüge (score zählt nur die).
  const mastered = sceneMastered(score, turns.length)
  useEffect(() => {
    if (phase !== 'done') return
    if (!alreadyDone && mastered) onComplete()
    onFinish?.({ mastered })
  }, [phase])
  // NPC-Zeile beim Erscheinen vorlesen (Hören-zuerst).
  useEffect(() => { if (phase === 'play') speak(turns[turn]?.npc) }, [phase, turn])

  if (phase === 'warmup') {
    return <SceneWarmup node={node} phrases={phrases} shaky={shaky}
      onDone={() => setPhase('play')} onClose={onClose} />
  }

  if (phase === 'intro') {
    return (
      <div style={{ padding: 20 }}>
        <UebenHead title={node.title} idx={0} total={turns.length} onClose={onClose} />
        <Card style={{ textAlign: 'center', padding: '24px 18px' }}>
          <Emoji name={node.emoji} size={64} />
          <p style={{ fontSize: 13, color: C.textMuted, margin: '14px 0 2px', letterSpacing: 1 }}>SITUATION</p>
          <p style={{ fontWeight: 600, fontSize: 17, color: C.sumi, margin: 0 }}>{node.goal}</p>
        </Card>
        {phrases.length > 0 && (
          <div style={{ background: `${C.indigo}0E`, border: `1px solid ${C.indigo}33`, borderRadius: 12, padding: '12px 14px', marginTop: 12, fontSize: 13, color: C.sumi, lineHeight: 1.6 }}>
            🧤 Vorher wärmst du kurz auf: die {phrases.length} Sätze, die du gleich brauchst – hören, verstehen, einmal wiedererkennen. Dauert {phrases.length > 5 ? 'eine Minute' : 'eine halbe Minute'}.
          </div>
        )}
        <Btn onClick={() => setPhase(phrases.length ? 'warmup' : 'play')} style={{ width: '100%', marginTop: 16 }}>
          {phrases.length ? 'Aufwärmen & los →' : 'Los geht\u2019s →'}
        </Btn>
        {/* Wer die Szene schon gemeistert hat, darf das Aufwärmen überspringen –
            für ihn ist es Wiederholung, nicht Vorbereitung. */}
        {alreadyDone && phrases.length > 0 && (
          <Btn onClick={() => setPhase('play')} variant="ghost" style={{ width: '100%', marginTop: 8 }}>Direkt in die Szene</Btn>
        )}
      </div>
    )
  }
  if (phase === 'done' && !mastered) {
    // Ehrlich abstufen: „Fast!“ nur, wenn genau ein Treffer zur 2/3-Grenze fehlt.
    const needed = Math.ceil(turns.length * 2 / 3)
    const head = needed - score === 1 ? 'Fast!' : 'Noch nicht ganz –'
    // Lief die Runde schon mit voller Hilfe, nichts versprechen, was es nicht gibt.
    const hadFullHelp = scaffold === 'voll'
    const again = 'Wärm dich noch einmal auf – die Sätze kommen gleich wieder.'
    return (
      <div style={{ padding: 20 }}>
        <UebenHead title={node.title} idx={turns.length - 1} total={turns.length} onClose={onClose} />
        <Card style={{ textAlign: 'center', padding: '28px 18px' }}>
          <div style={{ fontSize: 44 }}>💪</div>
          <p style={{ fontWeight: 600, fontSize: 18, color: C.sumi, margin: '8px 0 2px' }}>{head} {score} von {turns.length} richtig</p>
          <p style={{ color: C.textMuted, fontSize: 13, lineHeight: 1.6, margin: '6px 0 0' }}>
            {alreadyDone
              ? `Die Szene bleibt erledigt. ${hadFullHelp ? again : 'Eine Runde mit voller Hilfe festigt, was gerade gewackelt hat.'}`
              : `Gemeistert ist die Szene ab zwei Dritteln. ${hadFullHelp ? again : 'Mit Übersetzung, Aufwärmen und klaren Antworten klappt es gleich.'}`}
          </p>
        </Card>
        <Btn onClick={onRetry} style={{ width: '100%', marginTop: 16 }}>{hadFullHelp ? 'Nochmal versuchen →' : 'Nochmal, diesmal mit Hilfe →'}</Btn>
        <Btn onClick={onClose} variant="ghost" style={{ width: '100%', marginTop: 8 }}>{backLabel}</Btn>
      </div>
    )
  }
  if (phase === 'done') {
    return (
      <div style={{ padding: 20 }}>
        <UebenHead title={node.title} idx={turns.length - 1} total={turns.length} onClose={onClose} />
        <Card style={{ textAlign: 'center', padding: '28px 18px' }}>
          <div style={{ fontSize: 44 }}>🎉</div>
          <p style={{ fontWeight: 600, fontSize: 18, color: C.sumi, margin: '8px 0 2px' }}>Szene gemeistert!</p>
          <p style={{ color: C.textMuted, fontSize: 14 }}>
            {score} / {turns.length} passend{!alreadyDone && ` · +${XP_PER_DIALOG} XP`}
          </p>
        </Card>
        {onFreeTalk && (
          <>
            <div style={{ background: `${C.indigo}0E`, border: `1px solid ${C.indigo}33`, borderRadius: 12, padding: '12px 14px', marginTop: 14, fontSize: 13, color: C.sumi, lineHeight: 1.6 }}>
              🗣 <b>Nächste Stufe:</b> dieselbe Situation, aber frei gesprochen – ohne Vorgaben und mit
              einer Wendung, die du noch nicht kennst.
            </div>
            <Btn onClick={onFreeTalk} variant="secondary" style={{ width: '100%', marginTop: 10 }}>Jetzt frei sprechen →</Btn>
          </>
        )}
        <Btn onClick={onClose} variant={onFreeTalk ? 'ghost' : 'primary'} style={{ width: '100%', marginTop: onFreeTalk ? 8 : 16 }}>{backLabel}</Btn>
      </div>
    )
  }

  const t = turns[turn]
  const revealed = ans != null
  const showDe = scaffold === 'voll' || revealed
  // Audio-only: die NPC-Zeile bleibt Text-los, bis geantwortet oder extra
  // eingeblendet wurde – erzwingt echtes Hörverstehen statt Mitlesen.
  const hideJp = settings.audioOnlyDialogs && !revealed && !peeked
  const choose = (o) => { if (revealed) return; setAns(o); speak(o); if (o === t.answer) { awardXp(XP_PER_CARD); if (!missed) setScore(s => s + 1) } }
  const next = () => {
    stopListening(); setHeard(null); setInterim('')
    if (turn === turns.length - 1) { setPhase('done'); return }
    setAns(null); setPeeked(false); setShowOptions(false); setMissed(false); setTurn(x => x + 1)
  }

  // Zuhören starten; das Ergebnis wählt die passende Option wie ein Fingertipp.
  // Keine sichere Zuordnung → Hinweis zeigen und nichts werten (kein Raten).
  const startMic = () => {
    setHeard(null); setInterim(''); setMic(true)
    startListening({
      onInterim: setInterim,
      onFinal: async (alts) => {
        const m = matchSpoken(alts, options)
        if (m.option) { setHeard({ text: m.heard, ok: true }); choose(m.option); return }
        // Keine feste Option passt: bei hinterlegtem eigenem API-Key sinngemäß
        // per KI prüfen lassen (siehe judgeAnswer in lib/claude.js). Ohne Key,
        // bei Netzfehler oder unklarem Ergebnis bleibt es beim bisherigen
        // „nicht erkannt" – es wird nie geraten.
        if (hasApiKey() && m.heard) {
          setJudging(true)
          const verdict = await judgeAnswer({ npcJp: t.npc, npcDe: t.de, sampleJp: t.answer, heard: m.heard })
          setJudging(false)
          if (verdict?.ok) {
            // `better` ist der eigentliche Lernwert: nicht nur „durchgekommen",
            // sondern wie man es wirklich sagt.
            setHeard({ text: m.heard, ok: true, free: true, better: verdict.better, note: verdict.note })
            setAns(m.heard)
            awardXp(XP_PER_CARD); if (!missed) setScore(s => s + 1)
            return
          }
          if (verdict) setMissed(true)
          setHeard({ text: m.heard, ok: false, free: verdict ? false : undefined, note: verdict?.note })
          return
        }
        setHeard({ text: m.heard, ok: false })
      },
      onError: (err) => setHeard({ text: '', ok: false, err }),
      onEnd: () => { setMic(false); setInterim('') },
    })
  }
  // Verdeckt bleiben die Optionen nur, solange man auf der freien Stufe spricht
  // und noch nicht geantwortet oder bewusst nachgesehen hat.
  const hideOptions = speakMode && scaffold === 'frei' && !revealed && !showOptions
  const micHint = heard && !heard.ok && (
    heard.err === 'not-allowed' ? 'Mikrofon-Zugriff verweigert – bitte in den Browser-Einstellungen für diese Seite erlauben.'
    : heard.err === 'network' ? 'Die Spracherkennung braucht eine Internetverbindung.'
    : heard.err === 'no-speech' ? 'Nichts gehört – sprich nach dem Antippen des Mikros einfach los.'
    : heard.err ? `Spracherkennung gerade nicht möglich (${heard.err}). Du kannst weiter antippen.`
    : heard.free === false ? `Verstanden: „${heard.text}" – ${heard.note || 'passt auch inhaltlich nicht ganz'}. Nochmal sprechen oder antippen.`
    : heard.text ? `Verstanden: „${heard.text}" – das passt zu keiner der Antworten. Nochmal sprechen oder antippen.`
    : 'Nichts verstanden – nochmal versuchen oder antippen.'
  )

  return (
    <div style={{ padding: 20 }}>
      <UebenHead title={node.title} idx={turn} total={turns.length} onClose={onClose} />
      {settings.audioOnlyDialogs && (
        <div style={{ display: 'inline-block', fontSize: 11, fontWeight: 700, color: C.indigo, background: `${C.indigo}12`, border: `1px solid ${C.indigo}40`, borderRadius: 20, padding: '3px 10px', marginBottom: 10 }}>
          🎧 Nur Audio – Text kommt nach deiner Antwort
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 16 }}>
        <Emoji name={t.emoji || node.emoji} size={48} />
        <div style={{ background: '#fff', border: `1px solid ${C.washiDark}`, borderRadius: 12, padding: '10px 14px', flex: 1 }}>
          {t.who && <div style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, marginBottom: 2 }}>{t.who}</div>}
          {hideJp ? (
            <>
              <button onClick={() => speak(t.npc)} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%',
                background: `${C.indigo}12`, border: `1px solid ${C.indigo}40`, borderRadius: 10,
                padding: '11px 14px', fontSize: 15, fontWeight: 600, color: C.indigo, cursor: 'pointer',
              }}>🔊 Anhören</button>
              <button onClick={() => setPeeked(true)} style={{ background: 'none', border: 'none', fontSize: 12, cursor: 'pointer', padding: '6px 0 0', color: C.textMuted }}>👀 Text zeigen</button>
            </>
          ) : (
            <>
              <TappableJp furi text={t.npc} size={19} hint />
              {showDe && <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>„{t.de}"</div>}
              <button onClick={() => speak(t.npc)} style={{ background: 'none', border: 'none', fontSize: 13, cursor: 'pointer', padding: '2px 0 0', color: C.textMuted }}>🔊 nochmal hören</button>
            </>
          )}
        </div>
      </div>
      <p style={{ fontWeight: 500, marginBottom: 12 }}>
        {speakMode && !revealed ? 'Was antwortest du? Sprich deine Antwort.' : 'Was antwortest du?'}
      </p>
      {speakMode && !revealed && (
        <div style={{ marginBottom: 12 }}>
          <button onClick={mic ? stopListening : startMic} disabled={judging} style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%',
            padding: '14px', borderRadius: 12, fontSize: 16, fontWeight: 700, cursor: judging ? 'default' : 'pointer',
            border: `2px solid ${mic ? C.shu : C.indigo}`,
            background: mic ? `${C.shu}14` : `${C.indigo}12`, color: mic ? C.shu : C.indigo,
            opacity: judging ? 0.7 : 1,
          }}>
            {judging ? '🤔 Wird geprüft …' : mic ? '🎙 Ich höre zu … (zum Stoppen tippen)' : '🎤 Antwort sprechen'}
          </button>
          {mic && interim && (
            <div style={{ fontSize: 16, fontFamily: JP, color: C.textMuted, marginTop: 8, textAlign: 'center' }}>
              {interim} …
            </div>
          )}
          {micHint && (
            <div style={{ fontSize: 12, color: C.shu, marginTop: 8, lineHeight: 1.5 }}>{micHint}</div>
          )}
        </div>
      )}
      {hideOptions && (
        <button onClick={() => setShowOptions(true)} style={{
          background: 'none', border: 'none', padding: 0, cursor: 'pointer',
          fontSize: 13, color: C.textMuted, fontFamily: 'inherit', marginBottom: 4,
        }}>👀 Antwortmöglichkeiten zeigen</button>
      )}
      <div style={{ display: hideOptions ? 'none' : 'grid', gridTemplateColumns: '1fr', gap: 8 }}>
        {options.map(o => {
          const correct = o === t.answer, chosen = o === ans
          const fb = feedbackColor(!revealed ? 'neutral' : correct ? 'correct' : chosen ? 'wrong' : 'neutral')
          return (
            <button key={o} onClick={() => choose(o)} disabled={revealed}
              style={{ padding: '12px 14px', borderRadius: 10, border: `2px solid ${fb.border}`,
                background: fb.bg,
                fontSize: 17, fontFamily: JP, color: C.sumi, cursor: revealed ? 'default' : 'pointer', textAlign: 'left' }}>{renderFuri(lineFuri(o))}</button>
          )
        })}
      </div>
      {revealed && (
        <>
          <p style={{ marginTop: 12, fontWeight: 600, color: (ans === t.answer || heard?.free) ? C.matcha : C.shu }}>
            {ans === t.answer || heard?.free ? '✓ Gute Antwort!' : '✗ Passt nicht ganz'}
            {heard?.ok && (
              <span style={{ display: 'block', fontWeight: 400, fontSize: 13, color: C.textMuted, marginTop: 2 }}>
                {heard.free ? `🎤🤖 Frei erkannt: „${heard.text}" passt inhaltlich.` : `🎤 Du hast gesagt: „${heard.text}"`}
              </span>
            )}
            <span style={{ display: 'block', fontWeight: 400, fontSize: 13, color: C.textMuted, marginTop: 2 }}>{t.who || 'NPC'}: „{t.de}"</span>
          </p>
          {/* Der eigentliche Lernwert einer frei gesprochenen Antwort: nicht nur
              „durchgekommen", sondern wie man es wirklich sagt. */}
          {heard?.better && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: `${C.matcha}12`, border: `1px solid ${C.matcha}44`, borderRadius: 10, padding: '9px 12px', marginTop: 10 }}>
              <span style={{ fontSize: 11, color: C.textMuted, letterSpacing: 0.5 }}>NATÜRLICHER</span>
              <span style={{ flex: 1, fontSize: 17, fontFamily: JP, color: C.matcha, fontWeight: 600 }}>{heard.better}</span>
              <button onClick={() => speak(heard.better)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 15 }} aria-label="Anhören">🔊</button>
            </div>
          )}
          <div style={{ background: '#fff', border: `1px solid ${C.washiDark}`, borderRadius: 10, padding: '10px 12px', marginTop: 10 }}>
            <div style={{ fontSize: 11, color: C.textMuted, letterSpacing: 1, marginBottom: 6 }}>RICHTIGE ANTWORT · WÖRTER ANTIPPEN</div>
            <TappableJp furi text={t.answer} size={18} />
          </div>
          <Btn onClick={next} style={{ width: '100%', marginTop: 12 }}>{turn === turns.length - 1 ? 'Fertig →' : 'Weiter →'}</Btn>
        </>
      )}
    </div>
  )
}

// ─── Hörstufe: Szene abspielen, dann EINE Verständnisfrage ───────────────────
// Unterste Stufe der Gesprächs-Treppe: erst nur zuhören. Die Szene läuft Zug für Zug
// ab – Gesprächspartner und die erwartete Antwort, mit Audio wie in der Szene –, ohne
// dass man selbst antworten muss. Der Text ist zunächst verdeckt (echtes Hinhören);
// wer nicht mitkommt, blendet ihn ein. Danach eine Frage aus den vorhandenen Daten
// (lib/dialog.js: listenQuestion). Bucht KEINEN Szenenabschluss.
function DialogListen({ node, onClose, onScript, backLabel = 'Zurück zum Pfad →' }) {
  const { awardXp } = useContext(ProgressCtx)
  // Gespielte Züge wie in der Szene (Wiederholungs-Knoten: gewürfelt) – die Frage
  // bezieht sich genau auf diese.
  const [turns] = useState(() => {
    if (node.review) {
      const pool = (node.from || []).flatMap(id => DIALOGS.find(d => d.id === id)?.turns || [])
      return shuffled(pool).slice(0, 5)
    }
    return node.turns || []
  })
  const [question] = useState(() => listenQuestion({ ...node, turns }))
  const [phase, setPhase] = useState('intro') // intro | play | question | done
  const [turn, setTurn] = useState(0)
  const [showText, setShowText] = useState(false)
  const [picked, setPicked] = useState(null)
  const [replay, setReplay] = useState(0)

  // Zug abspielen: erst der Gesprächspartner, dann die Antwort. Beim Weiterblättern
  // oder Verlassen bricht die Kette ab (sonst spräche die alte Antwort in den neuen Zug).
  useEffect(() => {
    if (phase !== 'play') return
    const t = turns[turn]
    if (!t) return
    let alive = true
    Promise.resolve(speak(t.npc)).then(() => { if (alive) speak(t.answer) })
    return () => { alive = false }
  }, [phase, turn, replay]) // eslint-disable-line
  useEffect(() => { if (phase === 'question' && question) speak(question.jp) }, [phase]) // eslint-disable-line
  useEffect(() => () => stopSpeaking(), [])

  if (phase === 'intro') {
    return (
      <div style={{ padding: 20 }}>
        <UebenHead title={node.title} idx={0} total={turns.length} onClose={onClose} />
        <Card style={{ textAlign: 'center', padding: '24px 18px' }}>
          <Emoji name={node.emoji} size={64} />
          <p style={{ fontSize: 13, color: C.textMuted, margin: '14px 0 2px', letterSpacing: 1 }}>HÖREN</p>
          <p style={{ fontWeight: 600, fontSize: 17, color: C.sumi, margin: 0 }}>{node.goal}</p>
        </Card>
        <div style={{ background: `${C.indigo}0E`, border: `1px solid ${C.indigo}33`, borderRadius: 12, padding: '12px 14px', marginTop: 12, fontSize: 13, color: C.sumi, lineHeight: 1.6 }}>
          👂 Du hörst die Szene einmal ganz – beide Seiten. Antworten musst du nichts. Am Ende kommt eine Frage dazu.
        </div>
        <Btn onClick={() => setPhase(turns.length ? 'play' : 'done')} style={{ width: '100%', marginTop: 16 }}>Anhören →</Btn>
      </div>
    )
  }

  if (phase === 'play') {
    const t = turns[turn]
    const last = turn === turns.length - 1
    const next = () => {
      stopSpeaking(); setShowText(false)
      if (last) { setPhase(question ? 'question' : 'done'); return }
      setTurn(x => x + 1)
    }
    return (
      <div style={{ padding: 20 }}>
        <UebenHead title={node.title} idx={turn} total={turns.length} onClose={onClose} />
        <div style={{ display: 'inline-block', fontSize: 11, fontWeight: 700, color: C.indigo, background: `${C.indigo}12`, border: `1px solid ${C.indigo}40`, borderRadius: 20, padding: '3px 10px', marginBottom: 10 }}>
          👂 Hörstufe – erst zuhören, dann eine Frage
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
          <Emoji name={t.emoji || node.emoji} size={44} />
          <div style={{ background: '#fff', border: `1px solid ${C.washiDark}`, borderRadius: 12, padding: '10px 14px', flex: 1, minHeight: 24 }}>
            {t.who && <div style={{ fontSize: 11, fontWeight: 700, color: C.textMuted, marginBottom: 2 }}>{t.who}</div>}
            {showText ? <TappableJp furi text={t.npc} size={18} /> : <span style={{ color: C.textMuted, fontSize: 14 }}>🔊 …</span>}
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
          <div style={{ background: `${C.indigo}0E`, border: `1px solid ${C.indigo}33`, borderRadius: 12, padding: '10px 14px', maxWidth: '85%', minHeight: 24 }}>
            {showText ? <TappableJp furi text={t.answer} size={18} /> : <span style={{ color: C.textMuted, fontSize: 14 }}>🔊 …</span>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 14, justifyContent: 'center', marginBottom: 8 }}>
          <button onClick={() => setReplay(r => r + 1)} style={{ background: 'none', border: 'none', fontSize: 13, cursor: 'pointer', color: C.textMuted }}>🔊 nochmal hören</button>
          {!showText && <button onClick={() => setShowText(true)} style={{ background: 'none', border: 'none', fontSize: 13, cursor: 'pointer', color: C.textMuted }}>👀 Text zeigen</button>}
        </div>
        <Btn onClick={next} style={{ width: '100%', marginTop: 8 }}>{last ? 'Zur Frage →' : 'Weiter →'}</Btn>
      </div>
    )
  }

  if (phase === 'question' && question) {
    const revealed = picked != null
    const right = revealed && picked === question.answer
    const choose = o => { if (revealed) return; setPicked(o); if (o === question.answer) awardXp(XP_PER_CARD) }
    return (
      <div style={{ padding: 20 }}>
        <UebenHead title={node.title} idx={turns.length - 1} total={turns.length} onClose={onClose} />
        <p style={{ fontSize: 11, color: C.textMuted, letterSpacing: 1, margin: '0 0 6px' }}>HAST DU ES VERSTANDEN?</p>
        <Card style={{ padding: '16px 18px', marginBottom: 14 }}>
          <div style={{ fontSize: 16, fontWeight: 600, color: C.sumi, lineHeight: 1.5 }}>{question.prompt}</div>
          <button onClick={() => speak(question.jp)} style={{ background: 'none', border: 'none', padding: '6px 0 0', cursor: 'pointer', fontSize: 13, color: C.indigo, fontFamily: 'inherit' }}>🔊 Antwort anhören</button>
        </Card>
        <div style={{ display: 'grid', gap: 8 }}>
          {question.options.map(o => {
            const fb = feedbackColor(!revealed ? 'neutral' : o === question.answer ? 'correct' : o === picked ? 'wrong' : 'neutral')
            return (
              <button key={o} onClick={() => choose(o)} disabled={revealed}
                style={{ padding: '12px 14px', borderRadius: 10, border: `2px solid ${fb.border}`, background: fb.bg,
                  fontSize: 15, color: C.sumi, textAlign: 'left', cursor: revealed ? 'default' : 'pointer', fontFamily: 'inherit' }}>„{o}"</button>
            )
          })}
        </div>
        {revealed && (
          <>
            <p style={{ marginTop: 12, fontWeight: 600, color: right ? C.matcha : C.shu }}>{right ? '✓ Gut zugehört!' : `✗ Gemeint war: „${question.answer}"`}</p>
            <div style={{ background: '#fff', border: `1px solid ${C.washiDark}`, borderRadius: 10, padding: '10px 12px', marginTop: 6 }}>
              <div style={{ fontSize: 11, color: C.textMuted, letterSpacing: 1, marginBottom: 6 }}>DIE ANTWORT · WÖRTER ANTIPPEN</div>
              <TappableJp furi text={question.jp} size={18} />
            </div>
            <Btn onClick={() => { stopSpeaking(); setPhase('done') }} style={{ width: '100%', marginTop: 12 }}>Weiter →</Btn>
          </>
        )}
      </div>
    )
  }

  // Ende: Hören zählt nicht als Abschluss – die Szene selbst ist der nächste Schritt.
  const right = question && picked === question.answer
  return (
    <div style={{ padding: 20 }}>
      <UebenHead title={node.title} idx={turns.length - 1} total={turns.length} onClose={onClose} />
      <Card style={{ textAlign: 'center', padding: '28px 18px' }}>
        <div style={{ fontSize: 44 }}>👂</div>
        <p style={{ fontWeight: 600, fontSize: 18, color: C.sumi, margin: '8px 0 2px' }}>{right ? 'Gut zugehört!' : 'Einmal gehört'}</p>
        <p style={{ color: C.textMuted, fontSize: 13, lineHeight: 1.6, margin: '6px 0 0' }}>
          {right ? `Die Frage hast du richtig beantwortet · +${XP_PER_CARD} XP. ` : ''}{onScript && 'Jetzt bist du dran: In der Szene antwortest du selbst.'}
        </p>
      </Card>
      {onScript && <Btn onClick={onScript} style={{ width: '100%', marginTop: 16 }}>Jetzt die Szene spielen →</Btn>}
      <Btn onClick={onClose} variant={onScript ? 'ghost' : 'primary'} style={{ width: '100%', marginTop: onScript ? 8 : 16 }}>{backLabel}</Btn>
    </div>
  )
}
