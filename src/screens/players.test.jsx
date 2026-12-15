import { describe, it, expect, vi } from 'vitest'

// speech.js greift beim Import auf navigator/window zu – im Node-Testlauf nicht vorhanden.
vi.mock('../lib/speech.js', () => ({
  speak: () => {}, speakItem: () => {}, stopSpeaking: () => {}, onSpeechState: () => () => {},
  itemReading: () => '', speakTokens: () => {}, copyText: async () => {},
}))
import { renderToString } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { DialogPlay, LessonPlayer, KanaIntroStep, SmallMarksCard, WordQuizStep } from './players.jsx'
import { KANA_LESSON_BY_ID, HX1 } from '../data/kana.js'
import { ProgressCtx } from '../state/ProgressContext.js'
import { getSettings } from '../useProgress.js'
import { DIALOGS } from '../data/dialogs.js'
import c20 from '../../test/fixtures/progress-c20.json'

// Render-Tests der Szenen-Stufen (Effekte laufen beim Server-Rendern nicht).
const noop = async () => {}
const render = props => renderToString(
  <ProgressCtx.Provider value={{ progress: c20, settings: getSettings(c20), awardXp: noop }}>
    <DialogPlay node={DIALOGS.find(d => d.id === 'd2')} alreadyDone={false} onComplete={() => {}} onClose={() => {}} {...props} />
  </ProgressCtx.Provider>,
).replace(/<!-- -->/g, '')

describe('DialogPlay – Stufen', () => {
  it('Skript (Standard): Situation und Aufwärmen', () => {
    const html = render({})
    expect(html).toContain('SITUATION')
    expect(html).toContain('Aufwärmen')
  })
  it("Hörstufe (mode 'listen'): eigener Einstieg, keine Antwort verlangt", () => {
    const html = render({ mode: 'listen' })
    expect(html).toContain('HÖREN')
    expect(html).toContain('Anhören →')
    expect(html).not.toContain('Aufwärmen')
  })
  it('Wiederholungs-Szene in der Hörstufe rendert ohne Absturz', () => {
    const html = render({ mode: 'listen', node: DIALOGS.find(d => d.id === 'dr1') })
    expect(html).toContain('HÖREN')
  })
  it('Abschluss nur ab 2/3, onFinish immer (Quelltext-Check der Buchungsregel)', () => {
    const src = readFileSync(new URL('./players.jsx', import.meta.url), 'utf-8')
    expect(src).toContain('if (!alreadyDone && mastered) onComplete()')
    expect(src).toContain('onFinish?.({ mastered })')
    expect(src).toContain('Nochmal, diesmal mit Hilfe')
    // Nach einer Runde mit voller Hilfe nichts versprechen; „Fast!“ nur knapp darunter.
    expect(src).toContain("hadFullHelp ? 'Nochmal versuchen →'")
    expect(src).toContain("needed - score === 1 ? 'Fast!'")
    // Von der KI abgelehnter Erstversuch zählt nicht mehr für score.
    expect(src).toContain('if (!missed) setScore(s => s + 1)')
    expect(src).not.toContain('an deiner Stelle')
  })
})

// Stufe 8: Kana-Lektion – Zeichen kennenlernen, Strichfolge nur noch freiwillig,
// Quiz über Wörter; hx1 mit Erklärkarten.

describe('LessonPlayer (Stufe 8)', () => {
  const plain = el => renderToString(el).replace(/<!-- -->/g, '')
  it('Einleitung einer Kana-Lektion: Wörter lesen, Schreiben freiwillig', () => {
    const html = plain(<LessonPlayer lesson={KANA_LESSON_BY_ID.h1} onComplete={() => {}} onClose={() => {}} />)
    expect(html).toContain('in echten Wörtern')
    expect(html).toContain('freiwillig')
    expect(html).not.toContain('übst es selbst zu schreiben')
    expect(html).toContain('0/8')               // Einleitung + 5 Zeichen + Quiz + Abschluss
  })
  it('Einleitung hx1: keine neuen Zeichen, eigene Schrittzahl', () => {
    const html = plain(<LessonPlayer lesson={HX1} onComplete={() => {}} onClose={() => {}} />)
    expect(html).toContain('Kleine Zeichen &amp; Striche')
    expect(html).toContain(`0/${HX1.cards.length + 3}`)
  })
  it('Zeichen-Seite: Strichfolge und Nachzeichnen hinter „Zeichen genauer ansehen“ (zugeklappt)', () => {
    const html = plain(<KanaIntroStep char="あ" />)
    expect(html).toContain('✍️ Zeichen genauer ansehen')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('Strichreihenfolge für')
  })
  it('hx1-Erklärkarte: lesbare Beispiele und „zum Hören“', () => {
    const html = plain(<SmallMarksCard card={HX1.cards.find(c => c.id === 'yoon')} lessonId="hx1" />)
    expect(html).toContain('きょう')
    expect(html).toContain('🔊 lesbar')
    expect(html).toContain('👂 zum Hören')
  })
  it('Wortquiz rendert die erste Frage', () => {
    const html = plain(<WordQuizStep lesson={KANA_LESSON_BY_ID.h2} onFinish={() => {}} />)
    expect(html).toContain(`Wörter lesen · 1 / ${KANA_LESSON_BY_ID.h2.words.length}`)
    expect(html).toMatch(/Welches Wort hörst du\?|Was bedeutet das Wort\?/)
  })
})
