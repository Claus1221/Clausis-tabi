import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import { TodayBar, TodayInfo } from './TodayBar.jsx'
import { nextAction } from '../../lib/today.js'
import { PATH } from '../../data/path.js'
import c20 from '../../../test/fixtures/progress-c20.json'

// Render-Tests für den Heute-Kopf: jede Art der nextAction-Antwort rendert ohne
// Absturz (ein nicht eingebundener Bezeichner fiele hier sofort auf).
const NOW = new Date(2026, 11, 14, 10, 0)
const node = id => PATH.find(n => n.id === id)
// renderToString trennt Textteile mit <!-- --> – für die Text-Vergleiche entfernt.
const clean = html => html.replace(/<!-- -->/g, '')
const render = action => clean(renderToString(<TodayBar action={action} onPrimary={() => {}} onSecondary={() => {}} />))
const base = { current: node('c1'), capped: false, due: 0, today: 0, limit: 30, doneToday: 0 }

const KINDS = {
  comeback: { ...base, kind: 'comeback', primary: { action: 'comeback', label: 'Willkommen zurück' }, secondary: { action: 'next', label: 'Weiter: Ankunft', node: node('c1') } },
  review: { ...base, kind: 'review', today: 15, due: 15, primary: { action: 'review', label: 'Wiederholen (15 Karten, ~6 Min.)' }, secondary: { action: 'next', label: 'Weiter: Ankunft', node: node('c1') } },
  next: { ...base, kind: 'next', today: 3, primary: { action: 'next', label: 'Weiter: さしすせそ', node: node('h3') }, secondary: { action: 'review', label: '3 wiederholen' } },
  practice: { ...base, kind: 'practice', capped: true, primary: { action: 'practice', label: 'Festigen: Kapitel 1', chapterId: 'c1', sub: 'Heute schon …' }, secondary: { action: 'next', label: 'Trotzdem weiter: Kapitel 2', node: node('c2') } },
  talk: { ...base, current: null, kind: 'talk', primary: { action: 'talk', label: 'Frei sprechen: Kennenlernen', talk: { id: 't-d1' } }, secondary: null },
  rest: { ...base, kind: 'rest', capped: true, primary: { action: 'rest', label: 'Für heute geschafft ✓' }, secondary: { action: 'next', label: 'Trotzdem weiter: Kapitel 2', node: node('c2') } },
  done: { ...base, current: null, kind: 'done', primary: { action: 'review', label: 'Alles erledigt 🎉 – Wiederholen' }, secondary: null },
}

describe('TodayBar', () => {
  for (const [kind, action] of Object.entries(KINDS)) {
    it(`rendert ${kind}: Primär-Label und Zweitknopf`, () => {
      const html = render(action)
      expect(html).toContain(action.primary.label)
      if (action.secondary) expect(html).toContain(action.secondary.label)
      expect(html).toContain('position:sticky')
    })
  }
  it('Pause ist ein ruhiger Hinweis, kein Knopf; Trotzdem-weiter bleibt ein Knopf', () => {
    const html = render(KINDS.rest)
    expect(html).not.toContain('Für heute geschafft ✓ →')
    expect(html).toContain('Trotzdem weiter: Kapitel 2 →')
  })
  it('Primärknopf mit Pfeil, keine Fällig-Gesamtzahl außerhalb des Wiederholen-Labels', () => {
    const html = render({ ...KINDS.next, due: 77 })
    expect(html).toContain('Weiter: さしすせそ →')
    expect(html).not.toContain('77')
  })
  it('ohne Aktion nichts', () => {
    expect(render(null)).toBe('')
  })
  it('rendert echte nextAction-Ergebnisse (Fixture Stand c20)', () => {
    for (const aiReady of [false, true]) {
      const a = nextAction(c20, {}, { now: NOW, aiReady })
      expect(render(a)).toContain(a.primary.label)
    }
  })
})

describe('TodayInfo', () => {
  it('Geschichte, erledigte Stationen und aktive Tage', () => {
    const html = clean(renderToString(<TodayInfo doneCount={12} total={100} activeWeek={3} onStory={() => {}} />))
    expect(html).toContain('📖 Deine Geschichte')
    expect(html).toContain('12 / 100 Stationen erledigt')
    expect(html).toContain('3/7 Tage diese Woche')
    expect(html).not.toContain('gemeistert')
  })
  it('ohne Wochenzahl (Wiedereinstieg) keine Tage-Angabe', () => {
    const html = clean(renderToString(<TodayInfo doneCount={0} total={100} activeWeek={null} onStory={() => {}} />))
    expect(html).not.toContain('Tage diese Woche')
  })
})
