import { useState, useEffect, useContext } from 'react'
import { C, JP } from '../theme.js'
import { ProgressCtx } from '../state/ProgressContext.js'
import { speak } from '../lib/speech.js'
import { SPEECH_INPUT_SUPPORTED, startListening, stopListening } from '../lib/listen.js'
import { SRS_RATINGS, feedbackColor } from '../lib/srs.js'
import { sentenceInfo, sentenceFormat, listenChoices, spokenMatches, sentenceOfKey } from '../lib/sentences.js'
import { sentenceSegments } from '../lib/wordInfo.js'
import { WordLine } from './WordCard.jsx'
import { BuildStep } from './BuildStep.jsx'
import { CardNote } from './japanese.jsx'
import { Card, Btn } from './ui.jsx'

// ─── Satzkarte (s:<id>) ──────────────────────────────────────────────────────
// Die Karteikarte für Kernsätze (data/sentences.js). Statt Aufdecken + Selbsteinschätzung
// eine kleine Aufgabe, reihum nach lib/sentences.js: sentenceFormat (nach „Nochmal“
// wieder Hören; Bauen nur, wo es etwas abfragt):
//   'listen'  Satz anhören → deutsche Bedeutung wählen (4 Möglichkeiten)
//   'build'   deutscher Satz → aus Kacheln bauen, mit 1–2 Ablenkern (lib/buildTiles.js)
//   'speak'   deutscher Satz → sprechen (Spracherkennung wie in den Szenen); jederzeit
//             „Stattdessen bauen“. Ohne Spracherkennung kommt gleich 'build'.
// Danach die Rückseite wie bei jeder Karte (Schrift, Lesung, Bedeutung, 🔊, Merkhilfe; jedes
// Wort antippbar → Wortkarte, components/WordCard.jsx)
// und die Bewertung: gewusst → Schwer/Gut/Leicht (3/4/5), nicht gewusst → „Weiter“ als
// „Nochmal“ (1). Was die Bewertung bewirkt, entscheidet der Aufrufer über onRate – die
// Regel „nur fällige Karten bewegen den Plan“ gilt wie überall (hooks/useReview.js).
// XP vergibt ebenfalls der Aufrufer (deshalb BuildStep mit xp={false}); die Auflösung
// zeigt die Rückseite unten, darum BuildStep mit showFeedback={false}.
// Gerendert über components/Flashcard.jsx, sobald der Schlüssel eine Satzkarte ist –
// so laufen Wiederholung, gemischtes Training und „Kurz üben“ ohne Sonderweg.
// `check` (Etappen-Check, components/reise/StageCheck.jsx): ein Versuch je Aufgabe, danach die
// Auflösung und nur „Weiter“ – onRate bekommt 4 (gewusst) oder 1, keine Merkhilfe, keine
// Selbsteinschätzung. Beim Sprechen zählt ein verstandener, aber unpassender Satz als der
// eine Sprech-Versuch; weil die Spracherkennung sich auch irrt, bleibt danach noch Bauen.
// `extraTiles` (Etappen-Check): Ablenker für kurze Sätze, damit auch deren Bauen etwas abfragt.
// `format` gibt das Format vor (Etappen-Check, Tests), `speechSupported` nur für Tests.

const FORMAT_LABEL = { listen: '🎧 HÖREN', build: '🧩 BAUEN', speak: '🎙 SPRECHEN' }

export function SentenceCard({ sentenceKey, onRate, badge, speechSupported = SPEECH_INPUT_SUPPORTED, format: forcedFormat, check = false, extraTiles }) {
  const { progress } = useContext(ProgressCtx)
  const s = sentenceInfo(sentenceKey)
  const [format, setFormat] = useState(() => forcedFormat || sentenceFormat((progress?.srs || {})[sentenceKey], { speechSupported, sentence: sentenceOfKey(sentenceKey) }))
  const [result, setResult] = useState(null)     // null = noch offen, true/false = gewusst?
  const [picked, setPicked] = useState(null)     // Hören: gewählte Bedeutung
  const [choices] = useState(() => listenChoices(sentenceOfKey(sentenceKey)))
  const [mic, setMic] = useState(false)
  const [interim, setInterim] = useState('')
  const [heard, setHeard] = useState(null)       // Sprechen: { text, err }

  // Hören: der Satz wird beim Erscheinen vorgespielt (das ist die Aufgabe).
  useEffect(() => {
    if (s && format === 'listen' && result == null) speak(s.say)
  }, [format]) // eslint-disable-line
  // Mikro nie offen lassen (Kartenwechsel, Abbruch).
  useEffect(() => () => stopListening(), [])

  if (!s) {
    // Unbekannte ID (sollte nie vorkommen – IDs werden nie gelöscht): nicht hängen bleiben.
    return (
      <Card style={{ textAlign: 'center', padding: 20 }}>
        <p style={{ color: C.textMuted, marginBottom: 12 }}>Diese Satzkarte gibt es nicht mehr.</p>
        <Btn onClick={() => onRate(4)} style={{ width: '100%' }}>Weiter →</Btn>
      </Card>
    )
  }

  const answered = result != null
  const chip = (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: C.textMuted, letterSpacing: 0.3, marginBottom: 8 }}>
      <span>{FORMAT_LABEL[format]} · SATZ</span>
      {badge && <span style={{ color: C.shu }}>{badge}</span>}
    </div>
  )

  const choose = (o) => { if (answered) return; setPicked(o); setResult(o === s.de) }

  const startMic = () => {
    setHeard(null); setInterim(''); setMic(true)
    startListening({
      onInterim: setInterim,
      onFinal: (alts) => {
        if (spokenMatches(sentenceOfKey(sentenceKey), alts)) { setResult(true); speak(s.say); return }
        setHeard({ text: (alts[0] || '').trim() })
      },
      onError: (err) => setHeard({ text: '', err }),
      onEnd: () => { setMic(false); setInterim('') },
    })
  }
  const micHint = heard && (
    heard.err === 'not-allowed' ? 'Mikrofon-Zugriff verweigert – bitte in den Browser-Einstellungen erlauben, oder baue den Satz stattdessen.'
    : heard.err === 'network' ? 'Die Spracherkennung braucht eine Internetverbindung.'
    : heard.err === 'no-speech' ? 'Nichts gehört – sprich nach dem Antippen des Mikros einfach los.'
    : heard.err ? `Spracherkennung gerade nicht möglich (${heard.err}).`
    : heard.text ? `Verstanden: „${heard.text}" – das passt noch nicht. ${check ? 'Bau den Satz stattdessen.' : 'Nochmal sprechen oder bauen.'}`
    : 'Nichts verstanden – nochmal versuchen oder bauen.'
  )

  const micSpent = check && !!heard?.text // Etappen-Check: der eine Sprech-Versuch ist verbraucht

  const prompt = (
    <Card style={{ textAlign: 'center', marginBottom: 14 }}>
      <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 6 }}>
        {format === 'speak' ? 'Sag auf Japanisch:' : 'Wie heißt das auf Japanisch?'}
      </div>
      <div style={{ fontSize: 20, fontWeight: 700, color: C.sumi, lineHeight: 1.35 }}>„{s.de}"</div>
    </Card>
  )

  let task
  if (format === 'listen') {
    task = (
      <>
        <Card style={{ textAlign: 'center', marginBottom: 14 }}>
          <button onClick={() => speak(s.say)} aria-label="Anhören"
            style={{ background: `${C.indigo}15`, border: `1px solid ${C.indigo}40`, borderRadius: 40, width: 72, height: 72, fontSize: 32, cursor: 'pointer', margin: '0 auto 8px' }}>🔊</button>
          <div style={{ fontSize: 13, color: C.textMuted }}>Was bedeutet dieser Satz?</div>
        </Card>
        <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
          {choices.map(o => {
            const fb = feedbackColor(!answered ? 'neutral' : o === s.de ? 'correct' : o === picked ? 'wrong' : 'neutral')
            return (
              <button key={o} onClick={() => choose(o)} disabled={answered}
                style={{ padding: '12px 10px', borderRadius: 8, border: `2px solid ${fb.border}`, background: fb.bg, fontSize: 15, color: C.sumi, cursor: answered ? 'default' : 'pointer', textAlign: 'left' }}>
                {o}
              </button>
            )
          })}
        </div>
      </>
    )
  } else if (format === 'build') {
    const step = { prompt: `Bilde: „${s.de}"`, tiles: s.tiles, answer: s.tiles, tr: s.de, say: s.say }
    task = <div style={{ marginBottom: 14 }}><BuildStep step={step} extraTiles={extraTiles} xp={false} showFeedback={false} onSolved={ok => setResult(!!ok)} /></div>
  } else {
    task = (
      <>
        {prompt}
        {!answered && (
          <>
            {!micSpent && <button onClick={mic ? stopListening : startMic} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%',
              padding: 14, borderRadius: 12, fontSize: 16, fontWeight: 700, cursor: 'pointer', marginBottom: 10,
              background: mic ? C.shu : C.indigo, color: '#fff', border: 'none',
            }}>{mic ? '⏹ Zuhören beenden' : '🎙 Sprechen'}</button>}
            {mic && interim && <p style={{ textAlign: 'center', fontFamily: JP, color: C.textMuted, margin: '0 0 10px' }}>{interim}</p>}
            {micHint && <p style={{ fontSize: 13, color: C.sumi, background: `${C.shu}0E`, border: `1px solid ${C.shu}33`, borderRadius: 8, padding: '8px 10px', margin: '0 0 10px', lineHeight: 1.5 }}>{micHint}</p>}
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <Btn variant="secondary" onClick={() => { stopListening(); setHeard(null); setFormat('build') }} style={{ flex: 1 }}>🧩 Stattdessen bauen</Btn>
              <Btn variant="ghost" onClick={() => { stopListening(); setResult(false) }} style={{ flex: 1 }}>Weiß ich nicht</Btn>
            </div>
          </>
        )}
      </>
    )
  }

  const back = answered && (
    <>
      <Card style={{ textAlign: 'center', marginBottom: 12, position: 'relative' }}>
        <button onClick={() => speak(s.say)} title="Anhören" aria-label="Anhören"
          style={{ position: 'absolute', top: 8, right: 10, background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>🔊</button>
        <div style={{ fontWeight: 700, color: result ? C.matcha : C.shu, marginBottom: 8 }}>{result ? '✓ Richtig!' : '✗ Noch nicht'}</div>
        {/* Jedes Wort antippbar → Wortkarte darüber (components/WordCard.jsx). */}
        <WordLine segments={sentenceSegments(s)} size={24} lineHeight={s.furi ? 1.9 : 1.4} style={{ marginBottom: 4 }} />
        {!s.furi && s.kana && s.kana !== s.jp && <div style={{ fontSize: 15, fontFamily: JP, color: C.indigo, marginBottom: 4 }}>{s.kana}</div>}
        <div style={{ fontSize: 14, color: C.textMuted }}>„{s.de}"</div>
        <div style={{ fontSize: 11, color: C.textMuted, fontStyle: 'italic', marginTop: 6 }}>💡 Tippe ein Wort für die Wortkarte</div>
      </Card>
      {!check && <CardNote itemKey={sentenceKey} />}
      {check ? (
        <Btn onClick={() => onRate(result ? 4 : 1)} style={{ width: '100%' }}>Weiter →</Btn>
      ) : result ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
          {SRS_RATINGS.filter(([, , q]) => q >= 3).map(([label, color, q]) => (
            <button key={label} onClick={() => onRate(q)}
              style={{ padding: '10px 4px', borderRadius: 8, border: `2px solid ${color}`, background: `${color}15`, color, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
              {label}
            </button>
          ))}
        </div>
      ) : (
        <Btn onClick={() => onRate(1)} style={{ width: '100%' }}>Weiter – kommt bald nochmal</Btn>
      )}
    </>
  )

  return (
    <div data-testid="sentence-card" data-format={format}>
      {chip}
      {task}
      {back}
    </div>
  )
}
