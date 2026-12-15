import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { JourneyMap } from './JourneyMap.jsx'
import { GoalSheet } from './GoalSheet.jsx'
import { PATH } from '../../data/path.js'
import { stationStates, collapsibleWorlds } from '../../lib/path.js'
import c20 from '../../../test/fixtures/progress-c20.json'
import beginner from '../../../test/fixtures/progress-beginner.json'

// Render-Tests der Reise-Karte (Stufe 9). Effekte laufen beim Server-Rendern nicht.
const render = (progress, props = {}) => renderToString(
  <JourneyMap path={PATH} progress={progress} onStart={() => {}} onSheet={() => {}} onTalk={() => {}} {...props} />,
).replace(/<!-- -->/g, '')

describe('JourneyMap', () => {
  it('Anfänger: drei Knotengrößen, START, Nebel, gesperrte Titel mit 🔒', () => {
    const html = render(beginner)
    expect(html).toContain('data-size="small"')
    expect(html).toContain('data-size="mid"')
    expect(html).toContain('data-size="milestone"')
    expect(html).toContain('START')
    expect(html).toContain('data-testid="map-fog"')
    expect(html).toContain('🔒')
    expect(html).not.toContain('data-world-collapsed')
    // Kapitel als Meilenstein mit Emoji statt 物
    expect(html).toContain('twemoji/2708.svg') // c1 airplane
  })
  it('Stand c20: erledigte Welten eingeklappt mit ✓ x/x und Sterne-Schnitt; aktuelle Welt offen', () => {
    const html = render(c20)
    const collapsed = collapsibleWorlds(PATH, stationStates(PATH, c20), c20)
    // e2, e3, e6 – in e1, e4, e5 wartet etwas Nachholbares (NEU), e7 liegt direkt vor der aktuellen
    expect([...collapsed].map(i => PATH[i].etappe)).toEqual(['e2', 'e3', 'e6'])
    expect((html.match(/data-world-collapsed=/g) || []).length).toBe(collapsed.size)
    expect(html).toMatch(/✓ \d+\/\d+/)
    expect(html).toContain('aufklappen ▾')
    expect(html).toMatch(/⭐ \d,\d/)
    // Station der eingeklappten Welt fehlt, die aktuelle ist da
    expect(html).not.toContain('data-node="c8"')
    // der Gipfel bleibt sichtbar und antippbar
    expect(html).toContain('data-node="fuji"')
    expect(html).toContain('START')
    expect(html).toContain('data-world-progress=')
  })
  it('aufgeklappt (expanded): Stationen der Welt wieder da, Talk-Knoten optional', () => {
    const all = collapsibleWorlds(PATH, stationStates(PATH, c20), c20)
    const html = render(c20, { expanded: all })
    expect(html).not.toContain('data-world-collapsed=')
    expect(html).toContain('data-node="c8"')
    expect(html).toContain('data-talk-node="t-d1"')
    expect(html).toContain('OPTIONAL')
    expect(html).toContain('談')
    expect(html).toContain('einklappen ▴')
  })
  it('Grammatik mit deutschem Kurzlabel statt Symbol-Kanji', () => {
    const html = render(c20, { expanded: collapsibleWorlds(PATH, stationStates(PATH, c20), c20) })
    expect(html).toContain('ich möchte …')
    expect(html).not.toContain('>欲<')
  })
  it('Nebel blockiert keine Klicks; Hooks vor jeder Bedingung', () => {
    const src = readFileSync(new URL('./JourneyMap.jsx', import.meta.url), 'utf-8')
    expect(src).toMatch(/data-testid="map-fog"[\s\S]{0,400}pointerEvents: 'none'/)
    const body = src.slice(src.indexOf('export function JourneyMap('))
    const firstReturn = body.search(/\n {2}(if \(|return )/)
    expect(body.slice(firstReturn)).not.toMatch(/\buse[A-Z]\w*\(/)
  })
})

describe('GoalSheet', () => {
  const goal = PATH.find(n => n.type === 'goal')
  it('erreicht (c20): Welten, Kapitel mit Sternen, Szenen, Sätze', () => {
    const html = renderToString(<GoalSheet node={goal} path={PATH} progress={c20} onClose={() => {}} />).replace(/<!-- -->/g, '')
    expect(html).toContain('Geschafft!')
    expect(html).toContain('Ausflug zum Fuji')
    expect(html).toContain('KAPITEL')
    expect(html).toContain('Ankunft in Japan')
    expect(html).toContain('SZENEN GEMEISTERT')
    expect(html).toMatch(/💬 \d+ Sätze gelernt/)
  })
  it('gesperrt (Anfänger): was noch fehlt', () => {
    const html = renderToString(<GoalSheet node={goal} path={PATH} progress={beginner} onClose={() => {}} />).replace(/<!-- -->/g, '')
    expect(html).toMatch(/🔒 Noch \d+ Stationen bis hierher/)
    expect(html).toContain('weitere')
    expect(html).not.toContain('Geschafft!')
  })
})
