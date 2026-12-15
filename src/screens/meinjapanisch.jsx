import { useState, useContext } from 'react'
import { C, JP } from '../theme.js'
import { ProgressCtx } from '../state/ProgressContext.js'
import { KANA_DATA, HIRA_ROWS, KATA_ROWS, LESSONS } from '../data/kana.js'
import { PHRASES } from '../data/phrases.js'
import { WORD_BLOCKS, WORD_BY_KANJI, ALL_WORDS, learnedWordKanji } from '../data/words.js'
import { GRAMMAR, GRAMMAR_SEQ } from '../data/grammar.js'
import { CHAPTERS, CHAPTER_WORD } from '../data/chapters.js'
import { DIALOGS } from '../data/dialogs.js'
import { TALKS } from '../data/talks.js'
import { PATH } from '../data/path.js'
import { speak, speakItem } from '../lib/speech.js'
import { totalKanaCount, completedKanaCount, completedKanaList } from '../lib/kanaStats.js'
import { SRS_STAGES, srsItemInfo } from '../lib/srs.js'
import { periodBuckets, weekSummary } from '../lib/progress.js'
import { chapterSrsKeys } from '../lib/chapters.js'
import { learnedItems } from '../lib/learned.js'
import { isGrammarKey } from '../lib/grammarSrs.js'
import { requiredTally, goalTally } from '../lib/path.js'
import { sceneTalksDone, isGrammarTalkId } from '../lib/talk.js'
import { learningStats, markPauseWeeks } from '../lib/stats.js'
import { effectiveGoal } from '../lib/comeback.js'
import { canDoList, worldOfStation, worldOfKana } from '../lib/canDo.js'
import { Card, LibSheet } from '../components/ui.jsx'
import { StrokeDisplay, DrawCanvas } from '../components/kana.jsx'
import { WordDetail, TappableSentence } from '../components/japanese.jsx'

// ─── 帳 Mein Japanisch ───────────────────────────────────────────────────────
// Führt die frühere Bibliothek (lernen.jsx) und den Fortschritt (fortschritt.jsx)
// zusammen: oben die Kann-Liste, darunter Satzbuch (Standard), Nachschlagen und
// EINE Statistik-Karte. Nur lesen – geschrieben wird hier nichts (Merkhilfen werden
// auf den Karten bearbeitet, „Fortschritt zurücksetzen“ steht in den Einstellungen).
// Level und aktive Tage stehen nur in der Statistik; Fällig-Zahlen gibt es hier keine.

// Kleine Abschnitts-Überschrift (wie im Rest der App).
function Label({ children, style }) {
  return <div style={{ fontSize: 11, color: C.shu, fontWeight: 700, letterSpacing: 1, marginBottom: 8, ...style }}>{children}</div>
}

// „✓ gelernt“ bzw. „kommt auf der Reise · Welt“ – die Marke beim Nachschlagen.
function LearnedMark({ learned, world }) {
  if (learned) return <span style={{ fontSize: 11, fontWeight: 700, color: C.matcha, whiteSpace: 'nowrap' }}>✓ gelernt</span>
  return (
    <span style={{ fontSize: 11, color: C.textMuted }}>
      kommt auf der Reise{world ? <> · <span style={{ fontFamily: JP }}>{world}</span></> : null}
    </span>
  )
}

// Schlichtes Textsuchfeld, geteilt von PhraseList/WordLibrary/GrammarLibrary.
function SearchInput({ value, onChange }) {
  return (
    <input value={value} onChange={e => onChange(e.target.value)} placeholder="Suchen…"
      style={{
        width: '100%', boxSizing: 'border-box', padding: '10px 14px', fontSize: 14,
        borderRadius: 10, border: `1px solid ${C.washiDark}`, background: '#fff',
        color: C.sumi, marginBottom: 14,
      }} />
  )
}

// Freundlicher Hinweis statt leerer Liste bei erfolgloser Suche.
function EmptySearchHint() {
  return (
    <p style={{ textAlign: 'center', color: C.textMuted, fontSize: 13, padding: '20px 0' }}>
      🔍 Keine Treffer. Versuch's mit einem anderen Suchwort.
    </p>
  )
}

// Umschalter (Segment-Control) – geteilt von Hauptansicht und Nachschlagen.
function Segments({ value, onChange, items, testId }) {
  return (
    <div data-testid={testId} style={{ display: 'flex', gap: 5, marginBottom: 18 }}>
      {items.map(([id, label]) => (
        <button key={id} onClick={() => onChange(id)} aria-pressed={value === id}
          style={{
            flex: 1, padding: '8px 2px', minHeight: 40, borderRadius: 8, cursor: 'pointer',
            border: `2px solid ${value === id ? C.shu : C.washiDark}`,
            background: value === id ? `${C.shu}15` : '#fff',
            color: value === id ? C.shu : C.textMuted, fontWeight: 600, fontSize: 12,
          }}>{label}</button>
      ))}
    </div>
  )
}

// ─── Kopf: Was du schon kannst ───────────────────────────────────────────────
const STATUS_STYLE = {
  gestempelt: { label: '印 gestempelt', color: C.matcha },
  bereit: { label: '印 Stempel wartet', color: '#7A5A14' },
  unterwegs: { label: 'unterwegs', color: C.indigo },
}
// Kompakt: Gestempelte Etappen ohne Auffrisch-Bedarf stehen eingeklappt als eine Zeile,
// sonst schöbe die Liste bei fortgeschrittenem Stand Satzbuch & Co. weit nach unten.
// Sichtbar bleiben, was gerade läuft oder aufgefrischt werden sollte, und die zuletzt
// gestempelte Etappe.
function CanDo({ progress }) {
  const all = canDoList(progress)
  const [showAll, setShowAll] = useState(false)
  const quiet = all.filter(w => w.status === 'gestempelt' && !w.refresh)
  const hidden = showAll || quiet.length <= 1 ? new Set() : new Set(quiet.slice(0, -1).map(w => w.key))
  const list = all.filter(w => !hidden.has(w.key))
  return (
    <Card style={{ marginBottom: 16, padding: '14px 14px 8px' }} >
      <div data-testid="can-do" style={{ fontSize: 11, color: C.textMuted, fontWeight: 700, letterSpacing: 1, marginBottom: 8 }}>WAS DU SCHON KANNST</div>
      {list.length === 0 ? (
        <p style={{ fontSize: 13, color: C.textMuted, margin: '0 0 8px' }}>Noch nichts – deine erste Station wartet auf der Reise 旅.</p>
      ) : list.map(w => {
        const st = STATUS_STYLE[w.status]
        // Kann-Satz als Aussage nur mit Stempel; unterwegs ist er das Ziel der Etappe.
        const can = w.status === 'gestempelt' && w.canDo
        return (
          <div key={w.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderTop: `1px solid ${C.washiDark}66` }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 14, color: C.sumi, lineHeight: 1.4 }}>{can || w.sub}</span>
              {!can && w.canDo && <span style={{ display: 'block', fontSize: 12, color: C.textMuted, lineHeight: 1.4 }}>Ziel: {w.canDo}</span>}
              {can && w.canDoJp && (
                <button onClick={() => speak(w.canDoSay)} aria-label={`Anhören: ${w.canDoJp}`}
                  style={{ display: 'block', background: 'none', border: 'none', padding: '4px 0', fontFamily: JP, fontSize: 14, color: C.indigo, cursor: 'pointer', textAlign: 'left' }}>{w.canDoJp} 🔊</button>
              )}
              <span style={{ display: 'block', fontSize: 11, color: C.textMuted }}><span style={{ fontFamily: JP }}>{w.world}</span> · {can ? `${w.sub} · ` : ''}{w.done}/{w.total}</span>
            </span>
            {w.refresh && (
              <span style={{ fontSize: 11, fontWeight: 700, color: C.shu, background: `${C.shu}12`, borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap' }}>auffrischen</span>
            )}
            <span style={{ fontSize: 11, fontWeight: 700, color: st.color, background: `${st.color}14`, borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap' }}>{st.label}</span>
          </div>
        )
      })}
      {quiet.length > 1 && (
        <button onClick={() => setShowAll(v => !v)}
          style={{ width: '100%', background: 'none', border: 'none', borderTop: `1px solid ${C.washiDark}66`, padding: '8px 0 4px', fontSize: 12, fontWeight: 600, color: C.indigo, cursor: 'pointer', textAlign: 'left' }}>
          {showAll ? '▾ Weniger zeigen' : `▸ ${quiet.length - 1} weitere ${quiet.length - 1 === 1 ? 'Etappe' : 'Etappen'} gestempelt – alle zeigen`}
        </button>
      )}
    </Card>
  )
}

// ─── Satzbuch ────────────────────────────────────────────────────────────────

// Aus freien Gesprächen übernommene Wendungen (progress.extraPhrases).
function MyPhrases({ extra }) {
  const list = Object.entries(extra || {}).sort((a, b) => String(b[1]?.addedAt || '').localeCompare(String(a[1]?.addedAt || '')))
  if (!list.length) return null
  return (
    <div style={{ marginBottom: 18 }}>
      <Label>AUS DEINEN GESPRÄCHEN</Label>
      {list.map(([jp, ph]) => (
        <Card key={jp} style={{ marginBottom: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: JP, fontSize: 17, marginBottom: 2 }}>{jp}</div>
              {ph?.kana && ph.kana !== jp && <div style={{ fontSize: 12, color: C.textMuted, fontFamily: JP }}>{ph.kana}</div>}
              {ph?.de && <div style={{ fontSize: 13, color: C.indigo, marginTop: 2 }}>{ph.de}</div>}
            </div>
            <button onClick={() => speakItem(jp)} aria-label="Anhören" style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', flexShrink: 0 }}>🔊</button>
          </div>
        </Card>
      ))}
    </div>
  )
}

// Gesammelte Merkhilfen (CardNote → progress.srs[key].note). Bearbeitet werden sie
// auf der Karte selbst; hier stehen sie gesammelt zum Nachlesen.
function MyNotes({ srs, extra }) {
  const list = Object.entries(srs || {}).filter(([, e]) => e && typeof e.note === 'string' && e.note.trim())
  if (!list.length) return null
  return (
    <div style={{ marginBottom: 18 }}>
      <Label>DEINE MERKHILFEN</Label>
      {list.map(([key, e]) => {
        const info = srsItemInfo(key, extra)
        const grammar = isGrammarKey(key)
        // Satzkarten (s:<id>): den Satz zeigen und vorlesen, nicht den Schlüssel.
        const sentence = info.isSentence ? info.sentence : null
        const shown = sentence ? sentence.jp : info.isSentence ? '文' : key
        return (
          <Card key={key} style={{ marginBottom: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: JP, fontSize: 17, marginBottom: 2 }}>
                  {grammar ? `${info.reading || '文'} ${info.sub || ''}` : shown}
                  {!grammar && info.reading && info.reading !== shown && <span style={{ fontSize: 12, color: C.textMuted }}> · {info.reading}</span>}
                </div>
                {!grammar && info.sub && <div style={{ fontSize: 12, color: C.textMuted }}>{info.sub}</div>}
                <div style={{ fontSize: 13, color: C.sumi, marginTop: 4, whiteSpace: 'pre-wrap' }}>💡 {e.note}</div>
              </div>
              {!grammar && (!info.isSentence || sentence) && (
                <button onClick={() => (sentence ? speak(sentence.say) : speakItem(key))} aria-label="Anhören" style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', flexShrink: 0 }}>🔊</button>
              )}
            </div>
          </Card>
        )
      })}
    </div>
  )
}

// Nützliche Reise-Sätze (data/phrases.js), nach Situation sortiert, mit Suche.
function PhraseList() {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const filtered = needle
    ? PHRASES.filter(p => p.jp.toLowerCase().includes(needle) || p.romaji.toLowerCase().includes(needle) || p.de.toLowerCase().includes(needle))
    : PHRASES
  const cats = [...new Set(filtered.map(p => p.cat))]
  return (
    <div>
      <Label>SÄTZE FÜR DIE REISE</Label>
      <p style={{ fontSize: 13, color: C.textMuted, marginBottom: 12 }}>
        {PHRASES.length} nützliche Sätze, nach Situation sortiert. 🔊 zum Anhören.
      </p>
      <SearchInput value={q} onChange={setQ} />
      {filtered.length === 0 ? (
        <EmptySearchHint />
      ) : cats.map(cat => (
        <div key={cat} style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 700, letterSpacing: 1, marginBottom: 8 }}>{cat.toUpperCase()}</div>
          {filtered.filter(p => p.cat === cat).map((p, i) => (
            <Card key={i} style={{ marginBottom: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: JP, fontSize: 17, marginBottom: 2 }}>{p.jp}</div>
                  <div style={{ fontSize: 12, color: C.textMuted }}>{p.romaji}</div>
                  <div style={{ fontSize: 13, color: C.indigo, marginTop: 2 }}>{p.de}</div>
                </div>
                <button onClick={() => speak(p.jp)} aria-label="Anhören" style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', flexShrink: 0 }}>🔊</button>
              </div>
            </Card>
          ))}
        </div>
      ))}
    </div>
  )
}

function Satzbuch({ progress }) {
  return (
    <div data-testid="satzbuch">
      <MyPhrases extra={progress.extraPhrases} />
      <MyNotes srs={progress.srs} extra={progress.extraPhrases} />
      <PhraseList />
    </div>
  )
}

// ─── Nachschlagen ────────────────────────────────────────────────────────────

// Kana-Tabelle — tippen öffnet Strichfolge, Lesung und Schreibfeld. Gelernte Zeichen
// sind grün hinterlegt.
function KanaLibrary({ progress }) {
  const [sel, setSel] = useState(null)
  const learned = new Set(completedKanaList(progress.completedLessons || []))
  const worldOf = worldOfKana()

  if (sel) {
    const d = KANA_DATA[sel]
    return (
      <LibSheet title={`${sel}${d?.romaji ? ` · ${d.romaji}` : ''}`} onClose={() => setSel(null)}>
        <div style={{ textAlign: 'center', marginBottom: 10 }}><LearnedMark learned={learned.has(sel)} world={worldOf[sel]} /></div>
        <StrokeDisplay char={sel} />
        <div style={{ textAlign: 'center', margin: '14px 0' }}>
          <button onClick={() => speak(sel)}
            style={{ background: `${C.indigo}15`, border: `1px solid ${C.indigo}40`, borderRadius: 20, padding: '4px 14px', fontSize: 13, cursor: 'pointer', color: C.indigo }}>
            🔊 Anhören
          </button>
          {d?.tip && <div style={{ fontSize: 13, color: C.textMuted, marginTop: 8 }}>💡 {d.tip}</div>}
        </div>
        <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 600, letterSpacing: 1, margin: '8px 0' }}>SELBST SCHREIBEN</div>
        <DrawCanvas char={sel} />
      </LibSheet>
    )
  }

  const Grid = ({ rows }) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {rows.map((row, ri) => (
        <div key={ri} style={{ display: 'flex', gap: 6 }}>
          {row.map(ch => {
            const on = learned.has(ch)
            return (
              <button key={ch} onClick={() => setSel(ch)} aria-label={`${ch}${on ? ', gelernt' : ''}`}
                style={{
                  flex: 1, aspectRatio: '1 / 1', minWidth: 0, background: on ? `${C.matcha}18` : '#fff',
                  border: `1px solid ${on ? `${C.matcha}66` : C.washiDark}`, borderRadius: 8, cursor: 'pointer',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                }}>
                <span style={{ fontSize: 22, fontFamily: JP, color: C.sumi, lineHeight: 1 }}>{ch}</span>
                <span style={{ fontSize: 9, color: on ? C.matcha : C.textMuted }}>{KANA_DATA[ch]?.romaji || ''}</span>
              </button>
            )
          })}
          {row.length < 5 && Array.from({ length: 5 - row.length }).map((_, k) => <div key={`s${k}`} style={{ flex: 1 }} />)}
        </div>
      ))}
    </div>
  )

  return (
    <div>
      <p style={{ fontSize: 13, color: C.textMuted, marginBottom: 14 }}>
        Alle Kana – grün hinterlegt hast du schon gelernt ({learned.size}/{totalKanaCount()}). Tippe ein Zeichen für Strichfolge, Lesung und Schreibfeld.
      </p>
      <Label>HIRAGANA</Label>
      <Grid rows={HIRA_ROWS} />
      <Label style={{ margin: '18px 0 8px' }}>KATAKANA</Label>
      <Grid rows={KATA_ROWS} />
    </div>
  )
}

// Alle Wörter, nach Thema gruppiert; „gelernt“ = Wort im Wiederholungs-Umlauf
// (Wortblock oder Kapitel erledigt) bzw. mit Plan-Eintrag.
function WordLibrary({ progress }) {
  const [sel, setSel] = useState(null)
  const [q, setQ] = useState('')

  if (sel) {
    const w = WORD_BY_KANJI[sel]
    return (
      <LibSheet title={`${w.kanji} · ${w.de}`} onClose={() => setSel(null)}>
        <WordDetail word={w} />
      </LibSheet>
    )
  }

  const learned = new Set(learnedItems(progress))
  const srs = progress.srs || {}
  const isLearned = w => learned.has(w.kanji) || srs[w.kanji]?.due != null
  const worldOf = worldOfStation()
  const needle = q.trim().toLowerCase()
  const matches = w => !needle || [w.kanji, w.kana, w.romaji, w.de].some(f => f.toLowerCase().includes(needle))
  const blocks = WORD_BLOCKS.map(block => ({ ...block, words: block.words.filter(matches) })).filter(b => b.words.length)

  return (
    <div>
      <p style={{ fontSize: 13, color: C.textMuted, marginBottom: 14 }}>
        Alle Wörter mit Kanji, Lesung, Bedeutung und Beispielsatz.
      </p>
      <SearchInput value={q} onChange={setQ} />
      {blocks.length === 0 ? (
        <EmptySearchHint />
      ) : blocks.map(block => (
        <div key={block.id} style={{ marginBottom: 18 }}>
          <Label>{block.theme} {block.title.toUpperCase()}</Label>
          {block.words.map(w => (
            <button key={w.kanji} onClick={() => setSel(w.kanji)}
              style={{
                display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left',
                background: '#fff', border: '1px solid rgba(33,31,27,0.05)', borderRadius: 12,
                boxShadow: 'var(--shadow-card)', padding: '10px 14px', marginBottom: 8, cursor: 'pointer',
              }}>
              <span style={{ fontSize: 30, fontFamily: JP, color: C.sumi, lineHeight: 1 }}>{w.kanji}</span>
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block', fontSize: 14, fontFamily: JP, color: C.indigo }}>{w.kana} · {w.romaji}</span>
                <span style={{ display: 'block', fontSize: 13, color: C.sumi }}>{w.de}</span>
                <LearnedMark learned={isLearned(w)} world={worldOf[`word:${block.id}`]} />
              </span>
              <span style={{ fontSize: 16, color: C.textMuted }}>›</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

// Alle Grammatik-Themen als read-only Erklärung (Beispiele antippbar, keine Übungen/XP).
function GrammarLibrary({ progress }) {
  const [sel, setSel] = useState(null)
  const [q, setQ] = useState('')

  if (sel) {
    const topic = GRAMMAR.find(t => t.id === sel)
    return (
      <LibSheet title={`${topic.glyph} · ${topic.title}`} onClose={() => setSel(null)}>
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
      </LibSheet>
    )
  }

  const done = new Set(progress.completedGrammar || [])
  const worldOf = worldOfStation()
  const needle = q.trim().toLowerCase()
  const filtered = needle
    ? GRAMMAR_SEQ.filter(t => [t.title, t.summary, t.glyph].some(f => (f || '').toLowerCase().includes(needle)))
    : GRAMMAR_SEQ

  return (
    <div>
      <p style={{ fontSize: 13, color: C.textMuted, marginBottom: 14 }}>
        Alle Grammatik-Themen zum Nachlesen – mit Beispielen zum Antippen.
      </p>
      <SearchInput value={q} onChange={setQ} />
      {filtered.length === 0 ? (
        <EmptySearchHint />
      ) : filtered.map(t => (
        <button key={t.id} onClick={() => setSel(t.id)}
          style={{
            display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left',
            background: '#fff', border: '1px solid rgba(33,31,27,0.05)', borderRadius: 12,
            boxShadow: 'var(--shadow-card)', padding: '12px 14px', marginBottom: 8, cursor: 'pointer',
          }}>
          <span style={{
            width: 42, height: 42, flexShrink: 0, borderRadius: 10, background: `${C.shu}12`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 20, fontFamily: JP, color: C.shu,
          }}>{t.glyph}</span>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: C.sumi }}>{t.title}</span>
            <span style={{ display: 'block', fontSize: 12, color: C.textMuted }}>{t.summary}</span>
            <LearnedMark learned={done.has(t.id)} world={worldOf[`grammar:${t.id}`]} />
          </span>
          <span style={{ fontSize: 16, color: C.textMuted }}>›</span>
        </button>
      ))}
    </div>
  )
}

function Nachschlagen({ progress }) {
  const [kind, setKind] = useState('woerter') // 'woerter' | 'grammatik' | 'kana'
  return (
    <div data-testid="nachschlagen">
      <Segments value={kind} onChange={setKind}
        items={[['woerter', '語 Wörter'], ['grammatik', '文 Grammatik'], ['kana', 'あ Schrift']]} />
      {kind === 'woerter' && <WordLibrary progress={progress} />}
      {kind === 'grammatik' && <GrammarLibrary progress={progress} />}
      {kind === 'kana' && <KanaLibrary progress={progress} />}
    </div>
  )
}

// ─── Statistik: EINE Karte, darunter die Abzeichen ───────────────────────────

const Divider = () => <div style={{ borderTop: `1px solid ${C.washiDark}`, margin: '14px 0' }} />
const SubLabel = ({ children }) => (
  <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 600, letterSpacing: 1, marginBottom: 10 }}>{children}</div>
)

function Statistik({ progress }) {
  const [period, setPeriod] = useState('woche')
  const [selBadge, setSelBadge] = useState(null)  // angetipptes Abzeichen (Detailzeile)
  // Sanfte Kennzahlen statt Tage in Folge (lib/stats.js): aktive Tage diese Woche,
  // Lerntage gesamt; Serien-Abzeichen an der längsten je erreichten Serie.
  const stats = learningStats(progress)
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0

  const completed = progress.completedLessons || []
  const kanaDone = completedKanaCount(completed)
  const kanaTotal = totalKanaCount()
  const grammarDone = (progress.completedGrammar || []).length
  const chaptersDone = (progress.completedChapters || []).length

  // Wortschatz = Wort-Blöcke UND Kapitel-Vokabeln (eindeutig, 11 Wörter kommen
  // in beiden vor). Nur die Blöcke zu zählen würde den Großteil unterschlagen.
  const wordsKnown = new Set([
    ...learnedWordKanji(progress.completedWordBlocks || []),
    ...(progress.completedChapters || []).flatMap(id => { const c = CHAPTERS.find(x => x.id === id); return c ? chapterSrsKeys(c) : [] }),
  ]).size
  const wordsTotal = new Set([...ALL_WORDS.map(w => w.kanji), ...Object.keys(CHAPTER_WORD)]).size

  // Level und XP-zum-nächsten-Level (1000 XP pro Level). Level steht NUR hier.
  const xpInLevel = stats.totalXp % 1000
  const xpToNext = 1000 - xpInLevel
  // Tagesziel heute (in der Wiedereinstiegswoche halbiert, lib/comeback.js).
  const goal = effectiveGoal(progress, stats.goal)
  const goalPct = Math.min(100, pct(stats.xpToday, goal))

  // Zeitraum-Chart. Im Monatsblick sind Wochen ohne XP nach dem ersten Lerntag
  // „Pause“ statt leerer Balken.
  const rawBuckets = periodBuckets(progress.xpByDate || {}, period)
  const buckets = period === 'monat' ? markPauseWeeks(rawBuckets, progress.xpByDate || {}) : rawBuckets
  const periodTotal = buckets.reduce((a, b) => a + b.xp, 0)
  const maxXP = Math.max(1, ...buckets.map(b => b.xp))

  // Wochen-Rückblick aus dem Tages-Journal.
  const week = weekSummary(progress)

  // Karten nach Kenntnisstand: dieselbe Menge wie die Wiederholung (ohne Grammatik-
  // Karten – die sind keine Vokabeln). Ohne Wiederholen-Knopf: „fällig“ steht nur im
  // Heute-Kopf der Reise und auf dem Wiederholen-Knopf im Üben-Tab.
  const curriculumSet = new Set(learnedItems(progress).filter(k => !isGrammarKey(k)))
  const srsVals = Object.entries(progress.srs || {}).filter(([k]) => curriculumSet.has(k)).map(([, v]) => v)
  const stageCounts = SRS_STAGES.map(s => ({ ...s, n: srsVals.filter(s.test).length }))
  const vocabTotal = srsVals.length

  const skills = [
    { label: 'Lesen (Kana)', value: pct(kanaDone, kanaTotal), detail: `${kanaDone} / ${kanaTotal} Zeichen`, color: C.shu },
    { label: 'Wortschatz', value: pct(wordsKnown, wordsTotal), detail: `${wordsKnown} / ${wordsTotal} Wörter`, color: '#8B6914' },
    { label: 'Grammatik', value: pct(grammarDone, GRAMMAR.length), detail: `${grammarDone} / ${GRAMMAR.length} Themen`, color: '#7B3FA0' },
    { label: 'Geschichte', value: pct(chaptersDone, CHAPTERS.length), detail: `${chaptersDone} / ${CHAPTERS.length} Kapitel`, color: C.matcha },
  ]

  // ─ Meilenstein-Abzeichen: jedes mit messbarem Stand (now/goal) ─
  const hiraNow = LESSONS.filter(l => l.script === 'Hiragana' && completed.includes(l.id)).reduce((a, l) => a + l.kana.length, 0)
  const kataNow = LESSONS.filter(l => l.script === 'Katakana' && completed.includes(l.id)).reduce((a, l) => a + l.kana.length, 0)
  const dialogsDone = (progress.completedDialogs || []).length
  const dialogsTotal = DIALOGS.filter(d => !d.section).length
  // Freie Gespräche zu Szenen ('t-dX') – Grammatik-Gespräche ('gt-…') zählen extra.
  const talksDone = sceneTalksDone(progress)
  const grammarTalksDone = (progress.completedTalks || []).filter(isGrammarTalkId).length
  const talksTotal = TALKS.length
  const fiveStar = Object.values(progress.chapterStars || {}).filter(v => v >= 5).length
  // Nur Pflicht-Stationen (optionale Talk-Knoten zählen nicht zum Gipfel/zur Reise).
  // Nachholbare Stationen (vor dem Stand, z. B. hx1) zählen erst, wenn sie erledigt sind,
  // und ein erreichter Gipfel bleibt erreicht (lib/path.js: requiredTally, goalTally).
  const { done: preGoalDone, total: preGoalTotal } = goalTally(PATH, 'fuji', progress)
  const { done: nodesDone, total: nodesTotal } = requiredTally(PATH, progress)

  const badges = [
    { icon: '👣', label: 'Erste Schritte', sub: 'Erste Lektion geschafft', now: Math.min(completed.length, 1), goal: 1 },
    { icon: '🈴', label: 'Hiragana-Meister', sub: 'Alle 46 Hiragana gelernt', now: hiraNow, goal: 46 },
    { icon: '🈚', label: 'Katakana-Meister', sub: 'Alle 46 Katakana gelernt', now: kataNow, goal: 46 },
    { icon: '🔥', label: '3-Tage-Serie', sub: 'Einmal drei Tage in Folge gelernt', now: Math.min(stats.bestStreak, 3), goal: 3 },
    { icon: '🎯', label: '7-Tage-Serie', sub: 'Einmal eine ganze Woche am Stück dran', now: Math.min(stats.bestStreak, 7), goal: 7 },
    { icon: '🌸', label: 'Wortsammler', sub: '25 Wörter gelernt', now: Math.min(wordsKnown, 25), goal: 25 },
    { icon: '💮', label: 'Wortschatz-Profi', sub: '100 Wörter gelernt', now: Math.min(wordsKnown, 100), goal: 100 },
    { icon: '💬', label: 'Erstes Gespräch', sub: 'Erste Szene gemeistert', now: Math.min(dialogsDone, 1), goal: 1 },
    { icon: '🎭', label: 'Gesprächs-Profi', sub: 'Alle Gesprächs-Szenen gemeistert', now: dialogsDone, goal: dialogsTotal },
    { icon: '🗣', label: 'Frei gesprochen', sub: 'Erstes freies Gespräch gemeistert', now: Math.min(talksDone, 1), goal: 1 },
    { icon: '🏮', label: 'Gesprächspartner', sub: 'Alle freien Gespräche gemeistert', now: talksDone, goal: talksTotal },
    { icon: '💭', label: 'Grammatik gesprochen', sub: 'Ein Grammatik-Thema im Gespräch gemeistert', now: Math.min(grammarTalksDone, 1), goal: 1 },
    { icon: '📐', label: 'Grammatik-Kenner', sub: 'Alle Grammatik-Themen verstanden', now: grammarDone, goal: GRAMMAR.length },
    { icon: '🎓', label: 'Fest im Kopf', sub: 'Erste Vokabel „Gemeistert"', now: Math.min(stageCounts[4].n, 1), goal: 1 },
    { icon: '⭐', label: 'Sternenhimmel', sub: 'Drei Kapitel mit 5 Sternen', now: Math.min(fiveStar, 3), goal: 3 },
    { icon: '🗻', label: 'Gipfel erreicht', sub: 'Den Ausflug zum Fuji geschafft', now: preGoalDone, goal: preGoalTotal },
    { icon: '📖', label: 'Geschichte komplett', sub: 'Alle Kapitel erlebt', now: chaptersDone, goal: CHAPTERS.length },
    { icon: '🏆', label: 'Level 5', sub: '5000 XP gesammelt', now: Math.min(stats.level, 5), goal: 5 },
    { icon: '🏯', label: 'Reise vollendet', sub: 'Jede Station der Reise gemeistert', now: nodesDone, goal: nodesTotal },
  ].map(b => ({ ...b, earned: b.now >= b.goal }))
  const earnedCount = badges.filter(b => b.earned).length

  return (
    <div data-testid="statistik">
      <Card style={{ marginBottom: 16 }}>
        {/* Kopfzahlen – bewusst keine Tage-in-Folge-Zahl */}
        <div style={{ display: 'flex', justifyContent: 'space-around', textAlign: 'center' }}>
          {[
            [stats.level, 'Level', C.indigo],
            [stats.totalXp, 'XP gesamt', C.shu],
            [`${stats.activeWeek}/7`, 'aktive Tage diese Woche', C.matcha],
            [stats.activeTotal, 'Lerntage gesamt', '#8B6914'],
          ].map(([n, label, color]) => (
            <div key={label} style={{ flex: 1 }}>
              <div style={{ fontSize: 20, fontWeight: 700, color }}>{n}</div>
              <div style={{ fontSize: 10.5, color: C.textMuted, lineHeight: 1.25 }}>{label}</div>
            </div>
          ))}
        </div>

        <Divider />
        {/* Tagesziel heute und Level-Balken */}
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: C.textMuted, marginBottom: 6 }}>
          <span style={{ fontWeight: 600, letterSpacing: 1 }}>TAGESZIEL HEUTE</span>
          <span>{stats.xpToday} / {goal} XP</span>
        </div>
        <div style={{ height: 8, background: C.washiDark, borderRadius: 4, overflow: 'hidden', marginBottom: 12 }}>
          <div style={{ height: '100%', width: `${goalPct}%`, background: C.matcha, borderRadius: 4 }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: C.textMuted, marginBottom: 6 }}>
          <span style={{ fontWeight: 600, letterSpacing: 1 }}>LEVEL {stats.level} → {stats.level + 1}</span>
          <span>{xpInLevel} / 1000 XP</span>
        </div>
        <div style={{ height: 8, background: C.washiDark, borderRadius: 4, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${xpInLevel / 10}%`, background: C.indigo, borderRadius: 4, transition: 'width 0.3s' }} />
        </div>
        <div style={{ fontSize: 12, color: C.textMuted, marginTop: 6 }}>Noch <strong style={{ color: C.sumi }}>{xpToNext} XP</strong> bis Level {stats.level + 1}</div>

        <Divider />
        {/* XP-Verlauf mit Zeitraum-Auswahl */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span style={{ fontSize: 11, color: C.textMuted, fontWeight: 600, letterSpacing: 1 }}>XP-VERLAUF</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {[['woche', 'Woche'], ['monat', 'Monat'], ['jahr', 'Jahr']].map(([id, label]) => (
              <button key={id} onClick={() => setPeriod(id)}
                style={{ padding: '3px 10px', borderRadius: 12, fontSize: 11, fontWeight: 600, cursor: 'pointer',
                  border: 'none', background: period === id ? C.shu : C.washiDark, color: period === id ? '#fff' : C.textMuted }}>{label}</button>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', gap: period === 'jahr' ? 3 : 6, alignItems: 'flex-end', height: 80 }}>
          {buckets.map((d, i) => (
            <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              {d.pause && <span style={{ fontSize: 10, color: C.textMuted, fontStyle: 'italic' }}>Pause</span>}
              <div style={{ width: '100%', background: d.xp > 0 ? C.shu : d.pause ? 'transparent' : C.washiDark, border: d.pause ? `1px dashed ${C.washiDark}` : 'none', boxSizing: 'border-box', borderRadius: '3px 3px 0 0', height: d.pause ? 10 : `${Math.round(d.xp / maxXP * 60)}px`, minHeight: d.xp > 0 ? 4 : 2 }} />
              <span style={{ fontSize: period === 'jahr' ? 8 : 10, color: C.textMuted }}>{d.label}</span>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 8, fontSize: 13, color: C.textMuted }}>
          Summe ({period === 'woche' ? 'Woche' : period === 'monat' ? '4 Wochen' : 'Jahr'}): <strong style={{ color: C.sumi }}>{periodTotal} XP</strong>
        </div>

        <Divider />
        {/* Wochen-Rückblick: was diese Woche konkret gelernt wurde */}
        <SubLabel>DIESE WOCHE</SubLabel>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, textAlign: 'center' }}>
          {[
            [week.xp, 'XP'],
            [week.words, week.words === 1 ? 'neues Wort' : 'neue Wörter'],
            [week.kana, 'neue Kana'],
            [week.chapters, 'Kapitel'],
            [week.scenes, week.scenes === 1 ? 'Gespräch' : 'Gespräche'],
            [week.grammar || 0, 'Grammatik'],
          ].map(([n, label]) => (
            <div key={label}>
              <div style={{ fontSize: 18, fontWeight: 700, color: n > 0 ? C.indigo : C.textMuted }}>{n}</div>
              <div style={{ fontSize: 10, color: C.textMuted }}>{label}</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 12, color: C.textMuted, marginTop: 10, textAlign: 'center' }}>
          {week.xp === 0
            ? 'Noch still diese Woche – die nächste Station wartet. 🌱'
            : week.days >= 5 ? 'Starke Woche! 🎉' : 'Bleib dran!'}
        </div>

        <Divider />
        {/* Karten nach Kenntnisstand */}
        <SubLabel>KARTEN NACH KENNTNISSTAND · {vocabTotal}</SubLabel>
        {vocabTotal === 0 ? (
          <p style={{ fontSize: 13, color: C.textMuted, margin: 0 }}>Noch keine Karten im Wiederholungsplan. Lerne Kana und Wörter auf der Reise.</p>
        ) : (
          <>
            <div style={{ display: 'flex', height: 10, borderRadius: 5, overflow: 'hidden', marginBottom: 8 }}>
              {stageCounts.map(s => s.n > 0 && <div key={s.label} style={{ width: `${s.n / vocabTotal * 100}%`, background: s.color }} />)}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
              {stageCounts.map(s => (
                <span key={s.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: C.sumi }}>
                  <span style={{ width: 9, height: 9, borderRadius: 2, background: s.color }} />
                  {s.label} <span style={{ color: C.textMuted, fontWeight: 600 }}>{s.n}</span>
                </span>
              ))}
            </div>
          </>
        )}

        <Divider />
        {/* Fertigkeiten mit Aufschlüsselung */}
        <SubLabel>FERTIGKEITEN</SubLabel>
        {skills.map(s => (
          <div key={s.label} style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
              <span style={{ fontSize: 13, fontWeight: 500 }}>{s.label}</span>
              <span style={{ fontSize: 12, color: C.textMuted }}>{s.detail} · {s.value}%</span>
            </div>
            <div style={{ height: 6, background: C.washiDark, borderRadius: 3, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${s.value}%`, background: s.color, borderRadius: 3 }} />
            </div>
          </div>
        ))}
      </Card>

      {/* Meilenstein-Abzeichen: Raster mit messbarem Stand je Abzeichen */}
      <Card style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 11, color: C.textMuted, marginBottom: 12, fontWeight: 600, letterSpacing: 1 }}>
          ABZEICHEN · {earnedCount}/{badges.length}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>
          {badges.map((b, i) => (
            <button key={i} onClick={() => setSelBadge(selBadge === i ? null : i)}
              style={{
                textAlign: 'center', padding: '10px 2px 8px', borderRadius: 10, cursor: 'pointer',
                background: b.earned ? `${C.matcha}14` : '#fff',
                border: `1px solid ${selBadge === i ? C.indigo : b.earned ? `${C.matcha}55` : C.washiDark}`,
                opacity: b.earned ? 1 : 0.55,
              }}>
              <div style={{ fontSize: 24, filter: b.earned ? 'none' : 'grayscale(1)', lineHeight: 1.2 }}>{b.icon}</div>
              <div style={{ fontSize: 9.5, fontWeight: 600, color: C.sumi, marginTop: 3, lineHeight: 1.25 }}>{b.label}</div>
              <div style={{ fontSize: 9, color: b.earned ? C.matcha : C.textMuted, marginTop: 2, fontWeight: 600 }}>
                {b.earned ? '✓ geschafft' : `${b.now} / ${b.goal}`}
              </div>
            </button>
          ))}
        </div>
        {selBadge != null && (
          <p style={{ fontSize: 12, color: C.sumi, marginTop: 10, marginBottom: 0, textAlign: 'center' }}>
            {badges[selBadge].icon} <strong>{badges[selBadge].label}</strong> – {badges[selBadge].sub}
          </p>
        )}
      </Card>
    </div>
  )
}

// ─── Screen ──────────────────────────────────────────────────────────────────
// initialView nur für Tests/Deep-Links; Standard ist das Satzbuch.
export default function MeinJapanischScreen({ initialView = 'satzbuch' }) {
  const { progress } = useContext(ProgressCtx)
  const [view, setView] = useState(initialView) // 'satzbuch' | 'nachschlagen' | 'statistik'

  return (
    <div style={{ padding: '16px 16px 0' }}>
      <h2 style={{ fontSize: 20, fontFamily: JP, color: C.indigo, marginBottom: 12 }}>
        帳 Mein Japanisch
      </h2>

      <CanDo progress={progress} />

      <Segments value={view} onChange={setView} testId="mj-views"
        items={[['satzbuch', '会 Satzbuch'], ['nachschlagen', '辞 Nachschlagen'], ['statistik', '進 Statistik']]} />

      {view === 'satzbuch' && <Satzbuch progress={progress} />}
      {view === 'nachschlagen' && <Nachschlagen progress={progress} />}
      {view === 'statistik' && <Statistik progress={progress} />}
    </div>
  )
}
