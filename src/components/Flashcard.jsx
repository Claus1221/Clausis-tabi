import { C, JP } from '../theme.js'
import { KANJI_ORIGIN } from '../data/kanjiOrigin.js'
import { speakItem } from '../lib/speech.js'
import { srsItemInfo, SRS_RATINGS, askableInGerman } from '../lib/srs.js'
import { Card, Btn } from './ui.jsx'
import { CardNote, KanjiOrigin } from './japanese.jsx'
import { SentenceCard } from './SentenceCard.jsx'
import { isSentenceKey } from '../lib/sentences.js'

// ─── Die eine Karteikarte ────────────────────────────────────────────────────
// Darstellung, Aufdecken und Selbstbewertung einer SRS-Karte – für die Wiederholung
// (SRSQuiz), die Karteikarten im gemischten Training (MixStep) und „Kurz üben“ auf der
// Reise (CardPractice). Früher drei Kopien, die auseinanderliefen (CardNote fehlte etwa
// in „Kurz üben“). Was mit der Bewertung passiert (Plan, XP), entscheidet der Aufrufer
// über onRate – die Regel „nur fällige Karten bewegen den Plan“ steht in hooks/useReview.js.
//
// direction (lib/srs.js: cardDirection):
//   'jp-de'  vorn die Schrift groß + 🔊; aufgedeckt Lesung, Bedeutung, Kanji-Herkunft, Merkhilfe
//   'de-jp'  vorn nur die deutsche Bedeutung („Wie heißt das auf Japanisch?“) – keine
//            Schrift und KEIN Ton (der verriete die Antwort); aufgedeckt Schrift, Lesung,
//            🔊, Kanji-Herkunft, Merkhilfe
// Karten ohne deutsche Bedeutung (Kana) oder mit japanischer Schrift in der Bedeutung
// fallen immer auf 'jp-de' zurück (lib/srs.js: askableInGerman).
// badge (optional): kleiner Hinweis oben links (z. B. „🔁 nochmal“).
// Satzkarten (s:<id>) sind keine Karteikarten zum Aufdecken: Sie laufen als kleine Aufgabe
// (Hören/Bauen/Sprechen) über components/SentenceCard.jsx – mit demselben onRate.

// Schriftgröße nach Länge: einzelnes Zeichen groß, Wörter mittel, Wendungen kleiner.
export const scriptSize = item => (item.length > 6 ? 30 : item.length > 1 ? 52 : 80)

export function Flashcard({ itemKey, direction = 'jp-de', flipped, onFlip, onRate, extraPhrases, badge }) {
  if (isSentenceKey(itemKey)) return <SentenceCard sentenceKey={itemKey} onRate={onRate} badge={badge} />
  const info = srsItemInfo(itemKey, extraPhrases)
  const deFirst = direction === 'de-jp' && askableInGerman(info)
  const showSound = !deFirst || flipped
  const script = (
    <div style={{ fontSize: scriptSize(itemKey), fontFamily: JP, marginBottom: 12, lineHeight: 1.3 }}>{itemKey}</div>
  )

  return (
    <div data-testid="flashcard" data-direction={deFirst ? 'de-jp' : 'jp-de'}>
      <Card style={{ textAlign: 'center', minHeight: 180, display: 'flex', flexDirection: 'column', justifyContent: 'center', marginBottom: 16, position: 'relative' }}>
        {badge && (
          <div style={{ position: 'absolute', top: 10, left: 12, fontSize: 11, color: C.shu, fontWeight: 600 }}>{badge}</div>
        )}
        {showSound && (
          <button onClick={() => speakItem(itemKey)} title="Anhören" aria-label="Anhören"
            style={{ position: 'absolute', top: 8, right: 10, background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>🔊</button>
        )}
        {deFirst ? (
          <>
            <div style={{ fontSize: 12, color: C.textMuted, letterSpacing: 0.3, marginBottom: 6 }}>Wie heißt das auf Japanisch?</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: C.sumi, marginBottom: 12, lineHeight: 1.3 }}>{info.de}</div>
            {flipped ? (
              <>
                {script}
                {info.reading && info.reading !== itemKey && (
                  <div style={{ fontSize: 20, fontWeight: 700, color: C.indigo, marginBottom: 4 }}>{info.reading}</div>
                )}
              </>
            ) : (
              <div style={{ color: C.textMuted, fontSize: 14 }}>Tippen zum Aufdecken</div>
            )}
          </>
        ) : (
          <>
            {script}
            {flipped ? (
              <>
                <div style={{ fontSize: 22, fontWeight: 700, color: C.indigo, marginBottom: 4 }}>{info.reading}</div>
                {info.sub && <div style={{ fontSize: 13, color: C.textMuted }}>{info.sub}</div>}
              </>
            ) : (
              <div style={{ color: C.textMuted, fontSize: 14 }}>Tippen zum Aufdecken</div>
            )}
          </>
        )}
      </Card>

      {flipped && [...itemKey].some(c => KANJI_ORIGIN[c]) && (
        <div style={{ marginBottom: 12 }}>
          <KanjiOrigin jp={itemKey} />
        </div>
      )}

      {flipped && <CardNote itemKey={itemKey} />}

      {!flipped ? (
        <Btn onClick={onFlip} style={{ width: '100%' }} variant="secondary">
          Aufdecken
        </Btn>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>
          {SRS_RATINGS.map(([label, color, q]) => (
            <button key={label} onClick={() => onRate(q)}
              style={{ padding: '10px 4px', borderRadius: 8, border: `2px solid ${color}`,
                background: `${color}15`, color, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
