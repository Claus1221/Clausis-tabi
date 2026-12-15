import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import { StationSheet } from './StationSheet.jsx'
import { CHAPTER_BY_ID } from '../../data/chapters.js'
import { WORD_BLOCKS } from '../../data/words.js'
import { chapterSrsKeys } from '../../lib/chapters.js'
import { sentencesForStation } from '../../lib/sentences.js'

// Render-Tests für das Sheet erledigter Stationen (Kapitel und andere Stationen).
const NOW = new Date(2026, 11, 14, 10, 0)
const card = (due, interval = 3) => ({ ease: 2.5, interval, reps: 2, due })
// renderToString trennt Textteile mit <!-- --> – für die Text-Vergleiche entfernt.
const render = (node, progress, aiReady = false) => renderToString(
  <StationSheet node={node} progress={progress} now={NOW} aiReady={aiReady} onReplay={() => {}} onPractice={() => {}} onClose={() => {}} />,
).replace(/<!-- -->/g, '')

describe('StationSheet – Kapitel', () => {
  const c1 = CHAPTER_BY_ID.c1
  const allSeen = Object.fromEntries(chapterSrsKeys(c1).map(k => [k, card('2026-12-30')]))
  it('Sterne, Hinweis, Kurz üben und Nochmal erleben', () => {
    const html = render({ type: 'chapter', id: 'c1' }, { completedChapters: ['c1'], chapterStars: { c1: 3 }, srs: allSeen })
    expect(html).toContain('KAPITEL')
    expect(html).toContain(c1.title)
    expect(html).toContain('3 / 5')
    expect(html).toContain('Solide Kenntnisse')
    expect(html).toContain('🎯 Kurz üben')
    expect(html).toContain('Nochmal erleben')
  })
  it('lange nicht wiederholt: Sterne verblasst, Bestwert bleibt', () => {
    const old = Object.fromEntries(chapterSrsKeys(c1).map(k => [k, { ...card('2026-12-30', 15), lr: '2026-08-01' }]))
    const html = render({ type: 'chapter', id: 'c1' }, { completedChapters: ['c1'], chapterStars: { c1: 4 }, srs: old })
    expect(html).toContain('4 / 5')
    expect(html).toContain('4 von 5 Sternen, verblasst')
    expect(html).toContain('Dein Bestwert bleibt')
  })
  it('nachträglich ergänzte Wörter: Neue Wörter entdecken', () => {
    const html = render({ type: 'chapter', id: 'c1' }, { completedChapters: ['c1'], srs: {} })
    expect(html).toContain('neue Wörter warten')
    expect(html).toContain('Neue Wörter entdecken')
  })
})

describe('StationSheet – andere Stationen', () => {
  const wb1 = WORD_BLOCKS.find(b => b.id === 'wb1')
  it('Wortblock: erledigt, Stand der Karten, Kurz üben', () => {
    const keys = wb1.words.map(w => w.kanji)
    const srs = Object.fromEntries(keys.map((k, i) => [k, i === 0 ? card('2026-12-13', 40) : card('2026-12-30')]))
    const html = render({ type: 'word', id: 'wb1' }, { completedWordBlocks: ['wb1'], srs })
    expect(html).toContain('erledigt ✓')
    expect(html).toContain(`${keys.length} Karten · 1 gefestigt · 1 fällig`)
    expect(html).toContain('🎯 Kurz üben')
    expect(html).toContain('↻ Nochmal erleben')
    expect(html).toContain(wb1.title)
  })
  it('Kana-Lektion: nichts fällig', () => {
    const html = render({ type: 'kana', id: 'h1' }, { completedLessons: ['h1'], srs: {} })
    expect(html).toContain('HIRAGANA')
    expect(html).toContain('5 Karten · 0 gefestigt · nichts fällig')
    expect(html).toContain('Kurz üben')
  })
  it('Grammatik: ohne Karteikarten kein Kurz üben, Nochmal erleben bleibt', () => {
    const html = render({ type: 'grammar', id: 'g2' }, { completedGrammar: ['g2'] })
    expect(html).toContain('erledigt ✓')
    expect(html).not.toContain('Kurz üben')
    expect(html).toContain('Nochmal erleben')
  })
  // Stufe 7: Szenen haben Satzkarten (s:<id>) – Stand und „Kurz üben“ wie andere Stationen.
  it('Szene: ihre Satzkarten mit Stand, Kurz üben und Nochmal erleben', () => {
    const n = sentencesForStation('d1').length
    const html = render({ type: 'dialog', id: 'd1' }, { completedDialogs: ['d1'] })
    expect(n).toBeGreaterThan(0)
    expect(html).toContain('erledigt ✓')
    expect(html).toContain(`${n} Karten · 0 gefestigt · nichts fällig`)
    expect(html).toContain('Kurz üben')
    expect(html).toContain('Nochmal erleben')
    expect(html).not.toContain('undefined')
  })
})

// Stufe 6: Talk-Knoten (freies Gespräch, optional) im selben Sheet.
describe('StationSheet – Talk-Knoten', () => {
  const node = { type: 'talk', id: 't-d2', optional: true }
  it('Szene noch nicht gemeistert: Grund statt Knopf', () => {
    const html = render(node, { completedDialogs: [] }, true)
    expect(html).toContain('GESPRÄCH FREI')
    expect(html).toContain('OPTIONAL')
    expect(html).toContain('data-testid="talk-reason"')
    expect(html).toContain('Erst die Szene')
    expect(html).not.toContain('Frei sprechen</button>')
    expect(html).not.toContain('Kurz üben')
  })
  it('ohne API-Key: Hinweis auf die Einstellungen', () => {
    const html = render(node, { completedDialogs: ['d2'] }, false)
    expect(html).toContain('API-Key')
    expect(html).not.toContain('🗣 Frei sprechen')
  })
  it('spielbar: Frei sprechen; erledigt: Nochmal frei sprechen', () => {
    expect(render(node, { completedDialogs: ['d2'] }, true)).toContain('🗣 Frei sprechen')
    const done = render(node, { completedDialogs: ['d2'], completedTalks: ['t-d2'] }, true)
    expect(done).toContain('erledigt ✓')
    expect(done).toContain('🗣 Nochmal frei sprechen')
  })
})
