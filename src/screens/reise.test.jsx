import { describe, it, expect, vi } from 'vitest'

// speech.js greift beim Import auf navigator/window zu – im Node-Testlauf nicht vorhanden.
vi.mock('../lib/speech.js', () => ({
  speak: () => {}, speakItem: () => {}, stopSpeaking: () => {}, onSpeechState: () => () => {},
  itemReading: () => '', speakTokens: () => {}, copyText: async () => {},
}))
import { renderToString } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import ReiseScreen, { practiceResult, ChapterPlayer } from './reise.jsx'
import { CHAPTER_BY_ID } from '../data/chapters.js'
import { ProgressCtx } from '../state/ProgressContext.js'
import { getSettings } from '../useProgress.js'
import c20 from '../../test/fixtures/progress-c20.json'
import beginner from '../../test/fixtures/progress-beginner.json'

// Render-Test des ganzen Reise-Screens über den ProgressCtx-Provider: fängt nicht
// eingebundene Bezeichner und Fehler im Kopf-/Karten-Aufbau ab (vgl. den Absturz,
// den dcfeb5a behoben hat). Effekte laufen beim Server-Rendern nicht.
const noop = async () => {}
const render = (progress, props = {}) => renderToString(
  <ProgressCtx.Provider value={{
    progress, settings: getSettings(progress), loading: false,
    awardXp: noop, completeLesson: noop, completeWordBlock: noop, completeGrammar: noop, completeChapter: noop,
    completeDialog: noop, completeTalk: noop, reviewCard: noop, scheduleNew: noop, bumpChapterStars: noop,
    finishComeback: noop, saveQuickTest: noop, markComebackStep: noop, saveSettings: noop, saveCheck: noop,
  }}>
    <ReiseScreen onReview={() => {}} onComebackCards={() => {}} {...props} />
  </ProgressCtx.Provider>,
)

describe('ReiseScreen', () => {
  it('Stand c20: Heute-Kopf mit Wiederholen (alle Karten fällig) und Weiter als Zweitknopf', () => {
    const html = render({ ...c20, xpByDate: {} })
    expect(html).toContain('data-testid="today-bar"')
    expect(html).toContain('Wiederholen (')
    expect(html).toContain('Weiter: ')
    expect(html).toContain('Stationen erledigt')
    expect(html).toContain('📖 Deine Geschichte')
    expect(html).toContain('🗺 Übersicht')
    // Streak-Ersatz (aktive Tage) steht nur in Mein Japanisch → Statistik
    expect(html).not.toContain('Tage diese Woche')
    // Alte Kopf-Elemente sind weg
    expect(html).not.toContain('Tagesziel')
    expect(html).not.toContain('Deine Reise 旅')
    expect(html).not.toContain('ERST ÜBEN')
    expect(html).not.toContain('Erst festigen')
  })
  it('Hinweis zur Neuordnung: einmalig, nur mit Fortschritt, nie neben dem Wiedereinstieg', () => {
    const base = { ...c20, xpByDate: {} }
    expect(render(base)).toContain('nichts ist verloren')
    expect(render({ ...base, settings: { ...base.settings, seenReorder: 1 } })).not.toContain('data-testid="reorder-note"')
    expect(render({ ...beginner, completedLessons: [], srs: {}, xpByDate: {} })).not.toContain('data-testid="reorder-note"')
    const back = render({ ...c20, xpByDate: { '2020-01-01': 50 } })
    expect(back).toContain('Schön, dass du wieder da bist')
    expect(back).not.toContain('data-testid="reorder-note"')
  })
  it('nach einer Pause: Willkommens-Karte statt Heute-Kopf, Weiter zurückgenommen darunter', () => {
    const html = render({ ...beginner, xpByDate: { '2020-01-01': 50 } })
    expect(html).toContain('Schön, dass du wieder da bist')
    expect(html).not.toContain('data-testid="today-bar"')
    expect(html).toContain('Weiter: ')
    expect(html).not.toContain('Tage diese Woche')
  })
  it('alle Hooks stehen vor dem ersten frühen return (Overlays wechseln sonst die Hook-Reihenfolge)', () => {
    const src = readFileSync(new URL('./reise.jsx', import.meta.url), 'utf-8')
    const body = src.slice(src.indexOf('export default function ReiseScreen('))
    const firstReturn = body.search(/\n {2}if \(/) // erstes Overlay-`if` auf oberster Ebene
    expect(firstReturn).toBeGreaterThan(0)
    expect(body.slice(0, firstReturn)).toMatch(/useMemo\(/)
    expect(body.slice(firstReturn)).not.toMatch(/\buse[A-Z]\w*\(/)
  })
  it('leerer Lernstand: erste Station als Weiter', () => {
    const html = render({ ...beginner, completedLessons: [], srs: {}, xpByDate: {} })
    expect(html).toContain('Weiter: ')
    expect(html).toContain('START')
  })
  it('Abschluss der Karten-Übung behauptet nur, was passiert ist', () => {
    expect(practiceResult(0, false)).toBe('Nichts war fällig – dein Wiederholungsplan bleibt, wie er ist.')
    expect(practiceResult(0, true)).toBe('Nichts war fällig – dein Wiederholungsplan bleibt, wie er ist.')
    expect(practiceResult(1, false)).toBe('1 fällige Karte ist in deinem Wiederholungsplan weitergerückt.')
    expect(practiceResult(3, true)).toBe('3 fällige Karten sind in deinem Wiederholungsplan weitergerückt. Das zählt für die Sterne dieses Kapitels.')
  })
  it('initialAction (aus einem Abschluss) rendert ohne Absturz; ausgeführt wird sie im Effekt', () => {
    const html = render({ ...c20, xpByDate: {} }, { initialAction: { action: 'next', label: 'Weiter', node: null }, onConsumeInitial: () => {} })
    expect(html).toContain('data-testid="today-bar"')
  })
  it('Rücksprungtext der Szene richtet sich nach dem Ort', () => {
    const reise = readFileSync(new URL('./reise.jsx', import.meta.url), 'utf-8')
    const ueben = readFileSync(new URL('./ueben.jsx', import.meta.url), 'utf-8')
    const players = readFileSync(new URL('./players.jsx', import.meta.url), 'utf-8')
    expect(players).toContain("backLabel = 'Zurück zum Pfad →'")
    expect(reise).toContain('backLabel="Zurück zur Reise →"')
    expect(reise).toContain('backLabel="Zurück zum Wiedereinstieg →"')
    expect(ueben).toContain('backLabel="Zurück zum Üben →"')
  })
  it('Stand c20: erledigte Welten eingeklappt, Karte aus JourneyMap', () => {
    const html = render({ ...c20, xpByDate: {} })
    expect(html).toContain('data-testid="journey-map"')
    expect(html).toContain('data-world-collapsed=')
    expect(html).toContain('aufklappen ▾')
    // aktuelle Station steht auf der Karte (Auto-Scroll-Ziel)
    expect(html).toContain('START')
  })
  it('Karte ist ausgelagert; reise.jsx reicht Ziel-Knoten an das GoalSheet', () => {
    const src = readFileSync(new URL('./reise.jsx', import.meta.url), 'utf-8')
    expect(src).toContain('<JourneyMap')
    expect(src).toContain("sheet?.type === 'goal'")
    expect(src).not.toContain('layoutMap(')
  })
  it('Stationen-Zähler: optionale Talk-Knoten zählen nicht mit, erlassene Nachhol-Stationen erst erledigt', () => {
    // requiredTally zählt nur Pflicht-Stationen (lib/path.js, Tests in lib/path.test.js).
    const src = readFileSync(new URL('./reise.jsx', import.meta.url), 'utf-8')
    expect(src).toContain('requiredTally(PATH, progress)')
  })
})

describe('ChapterPlayer', () => {
  const wrap = el => renderToString(
    <ProgressCtx.Provider value={{ progress: c20, settings: getSettings(c20), awardXp: noop }}>{el}</ProgressCtx.Provider>,
  )
  it('startet mit dem ersten Schritt, ohne Nochmal-Hinweis', () => {
    const html = wrap(<ChapterPlayer chapter={CHAPTER_BY_ID.c1} alreadyDone={false} onComplete={() => {}} onClose={() => {}} />)
    expect(html).toContain(CHAPTER_BY_ID.c1.title)
    expect(html).not.toContain('data-testid="chapter-retry"')
  })
  it('ChoiceStep und BuildStep melden ok an den Nochmal-Block', () => {
    const src = readFileSync(new URL('./reise.jsx', import.meta.url), 'utf-8')
    expect(src).toContain('onSolved(ok)')
    expect(src).toMatch(/<BuildStep[^>]*onSolved=\{onSolved\}/)
    expect(src).toMatch(/<ChoiceStep[^>]*onSolved=\{onSolved\}/)
  })
})
