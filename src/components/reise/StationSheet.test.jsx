import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import { StationSheet } from './StationSheet.jsx'
import { CHAPTER_BY_ID } from '../../data/chapters.js'
import { WORD_BLOCKS } from '../../data/words.js'
import { chapterSrsKeys } from '../../lib/chapters.js'

// Render-Tests für das Sheet erledigter Stationen (Kapitel und andere Stationen).
const NOW = new Date(2026, 11, 14, 10, 0)
const card = (due, interval = 3) => ({ ease: 2.5, interval, reps: 2, due })
// renderToString trennt Textteile mit <!-- --> – für die Text-Vergleiche entfernt.
const render = (node, progress) => renderToString(
  <StationSheet node={node} progress={progress} now={NOW} onReplay={() => {}} onPractice={() => {}} onClose={() => {}} />,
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
  it('Grammatik und Szene: ohne Karteikarten kein Kurz üben, Nochmal erleben bleibt', () => {
    for (const node of [{ type: 'grammar', id: 'g2' }, { type: 'dialog', id: 'd1' }]) {
      const html = render(node, { completedGrammar: ['g2'], completedDialogs: ['d1'] })
      expect(html).toContain('erledigt ✓')
      expect(html).not.toContain('Kurz üben')
      expect(html).toContain('Nochmal erleben')
    }
  })
})
